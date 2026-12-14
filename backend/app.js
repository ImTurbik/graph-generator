const express = require('express');
const app = express();
const path = require('path');
const math = require('mathjs');
const canvas = require('canvas');

const shiftAxis = 20;
const shiftId = 8;

function gridStep(range, pixels){
    const target = range / Math.max(1, pixels / 60);
    const base = 10 ** Math.floor(Math.log10(target));
    const ratio = target / base;
    const factor = [1, 2, 5, 10].find(value => value >= ratio) || 10;
    const step = factor * base;
    return Number.isFinite(step) && step > 0 ? step : target;
}

class Graph {
    constructor(){
            this.primitives = [];

            this.nextNumber = 1;

            this.width = 800;
            this.height = 800;

            this.grid = {
                show: true
            };

            this.limits = {
                xMin: -10,
                xMax: 10,
                yMin: -10,
                yMax: 10
            }

            this.scaleX = this.width / (this.limits.xMax - this.limits.xMin);
            this.scaleY = this.height / (this.limits.yMax - this.limits.yMin);
    }

    roundingNumber(num){
        return Number(Number(num).toPrecision(2));
    }

    getPrimitives(type){
        const primitives = type ? this.primitives.filter(point => point.type === type) : this.primitives;
        return primitives.map(point => ({
            ...point,
            x: this.roundingNumber(point.x),
            y: this.roundingNumber(point.y)
        }));
    }

    createPoint(x, y){
        this.primitives.push({x: this.roundingNumber(x), y: this.roundingNumber(y), id: this.nextNumber, link: 0, type: "p"});
        this.nextNumber += 1;
    }

    createLine(x1, y1, x2, y2){
        if (x1 === x2 && y1 === y2){
            return;
        }
        this.primitives.push({x: this.roundingNumber(x1), y: this.roundingNumber(y1), id: this.nextNumber, link: this.nextNumber + 1, type: "l"});
        this.primitives.push({x: this.roundingNumber(x2), y: this.roundingNumber(y2), id: this.nextNumber + 1, link: this.nextNumber, type: "l"});
        this.nextNumber += 2;
    }

    createFunction(str){
        const compiled = math.parse(str).compile();
        const first = this.nextNumber;
        const {xMin, xMax} = this.limits;
        const count = Math.max(20, Math.ceil(this.width / 2));
        for (let i = 0; i <= count; i++){
            const x = i === count ? xMax : xMin + (xMax - xMin) * (i / count);
            const y = Number(compiled.evaluate({x}));
            this.primitives.push({x, y, id: this.nextNumber, link: this.nextNumber + 1, type: "f"});
            this.nextNumber += 1;
        }
        if (this.nextNumber > first){
            this.primitives[this.primitives.length - 1].link = first;
        }
    }

    deletePoint(id){
        const primitive = this.primitives.findIndex(p => p.id === id);
        if (primitive !== -1){
            const deleteP = this.primitives[primitive];
            switch(deleteP.type){
                case "p":
                    this.primitives.splice(primitive, 1);
                    break;
                case "l":
                    this.primitives.splice(primitive, 1);
                    const el = this.primitives.findIndex(p => p.id === deleteP.link);
                    if (el !== -1){
                        this.primitives.splice(el, 1);
                    } else {
                        break;
                    }
                    break;
                case "f":
                    let nextP = deleteP;
                    while(true){
                        let linkP = nextP.link;
                        let el = this.primitives.findIndex(p => p.id === nextP.id);
                        if (el !== -1){
                            this.primitives.splice(el, 1);
                        } else {
                            break;
                        }
                        if (linkP === id){
                            break;
                        }
                        nextP = this.primitives.find(p => p.id === linkP);
                        if (!nextP){
                            break;
                        }
                    }
                break;
                default:
                    return false;
                }
                return true;
            } else {
            return false;
        }
    }

    clearPrimitives() {
        this.primitives = [];
        this.nextNumber = 1;
    }

    convertX(x){
        return (x - this.limits.xMin) * this.scaleX;
    }

    convertY(y){
        return this.height - (y - this.limits.yMin) * this.scaleY;
    }

    drawGridAxes(ctx){
        const xAxis = this.convertX(0);
        const yAxis = this.convertY(0);

        if (!this.grid.show){
            return;
        }

        ctx.beginPath();
        ctx.strokeStyle = '#808080';
        ctx.lineWidth = 1;
        ctx.font = '12px Arial';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#000000';

        const {xMin, xMax, yMin, yMax} = this.limits;
        const stepX = gridStep(xMax - xMin, this.width);
        const stepY = gridStep(yMax - yMin, this.height);
        const startX = Math.ceil(xMin / stepX);
        const startY = Math.ceil(yMin / stepY);
        const labelY = Math.max(0, Math.min(yAxis, this.height - 14));
        const labelX = Math.max(0, Math.min(xAxis, this.width - 45));

        for (let i = 0; i <= (xMax - xMin) / stepX; i++){
            const value = (startX + i) * stepX;
            if (value > xMax) break;
            const x = this.convertX(value);
            ctx.moveTo(x, 0);
            ctx.lineTo(x, this.height);
            if (x < this.width - 12) ctx.fillText(Number(value.toPrecision(12)), x + 2, labelY);
        }
        for (let i = 0; i <= (yMax - yMin) / stepY; i++){
            const value = (startY + i) * stepY;
            if (value > yMax) break;
            const y = this.convertY(value);
            ctx.moveTo(0, y);
            ctx.lineTo(this.width, y);
            if (y < this.height - 12 && Math.abs(y - labelY) >= 14){
                ctx.fillText(Number(value.toPrecision(12)), labelX + 2, y);
            }
        }

        ctx.stroke();
        ctx.beginPath();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2;

        ctx.moveTo(xAxis, 0);
        ctx.lineTo(xAxis, this.height);
        ctx.fillStyle = '#000000';
        ctx.fillText('y', xAxis - shiftAxis, 0);
        ctx.moveTo(0, yAxis);
        ctx.lineTo(this.width, yAxis);
        ctx.fillStyle = '#000000';
        ctx.fillText('x', this.width - shiftAxis, yAxis - shiftAxis);

        ctx.stroke();
        ctx.closePath();
    }

    drawPrimitives(ctx){
        if (this.primitives.length === 0){
            console.log("Примитивы отсутствуют");
        }
        ctx.strokeStyle = '#000000';
        ctx.fillStyle = '#000000';
        ctx.lineWidth = 2;
        for (const primitive of this.primitives){
            const x = this.convertX(primitive.x);
            const y = this.convertY(primitive.y);
            switch(primitive.type){
                case "p":
                    ctx.fillStyle = '#000000';
                    ctx.arc(x, y, 4, 0, Math.PI * 2);
                    ctx.fill();
                    break;
                case "l":
                    const secondP = this.primitives.find(p => p.id === primitive.link);
                    if (secondP && secondP.id > primitive.id){
                        ctx.beginPath();
                        ctx.moveTo(x, y);
                        ctx.lineTo(this.convertX(secondP.x), this.convertY(secondP.y));
                        ctx.stroke();
                    }
                    break;
                case "f":
                    const nextP = this.primitives.find(p => p.id === primitive.link);
                    if (nextP && nextP.id > primitive.id){
                        ctx.beginPath();
                        ctx.moveTo(x, y);
                        ctx.lineTo(this.convertX(nextP.x), this.convertY(nextP.y));
                        ctx.stroke();
                    }
                    break;
                default:
                    break;
            }
            if (primitive.type !== 'f' || primitive.id % 40 === 0){
            ctx.beginPath();


            // ctx.fillStyle = '#000000';
            // ctx.arc(x, y, 4, 0, Math.PI * 2);
            // ctx.fill();

            // ctx.fillStyle = '#ff0000';
            // ctx.font = '10px Arial';
            // ctx.fillText(primitive.id, x + shiftId, y - shiftId);
            }
        }
    }

    drawGraph(){
        const myCanvas = canvas.createCanvas(this.width, this.height);
        const ctx = myCanvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, this.width, this.height);
        this.drawGridAxes(ctx);
        this.drawPrimitives(ctx);
        return myCanvas.toBuffer('image/png');
    }
}

const graph = new Graph();

const frontend = path.join(__dirname, '..', 'frontend');

app.use(express.static(frontend));

app.get('/graph_parameters', function(request, response) {
    response.json({...graph, primitives: graph.getPrimitives()});
});

app.post('/graph_parameters', express.urlencoded({extended: false}), function(request, response) {
    const fields = request.body || {};
    const names = ['width', 'height', 'xMin', 'xMax', 'yMin', 'yMax'];
    const [width, height, xMin, xMax, yMin, yMax] = names.map(name => {
        const value = fields[name];
        return typeof value === 'string' && value.trim() ? Number(value) : NaN;
    });
    const show = fields.show === 'on';
    const xRange = xMax - xMin;
    const yRange = yMax - yMin;
    const scaleX = width / xRange;
    const scaleY = height / yRange;

    if (![width, height].every(size => Number.isInteger(size) && size >= 1 && size <= 2000) ||
        ![xMin, xMax, yMin, yMax, scaleX, scaleY].every(Number.isFinite) ||
        xRange <= 0 || yRange <= 0 || scaleX <= 0 || scaleY <= 0){
        return response.status(400).sendFile(path.join(frontend, 'settings-error.html'));
    }

    graph.width = width;
    graph.height = height;
    graph.limits = {xMin, xMax, yMin, yMax};
    graph.grid.show = show;
    graph.scaleX = scaleX;
    graph.scaleY = scaleY;
    response.redirect('/');
});

app.get('/graph_primitives', function(request, response) {
    response.json(graph.getPrimitives());
});

app.get('/graph_primitives/points', function(request, response) {
    response.json(graph.getPrimitives('p'));
});

app.get('/graph_primitives/lines', function(request, response) {
    response.json(graph.getPrimitives('l'));
});

app.get('/graph_primitives/functions', function(request, response) {
    response.json(graph.getPrimitives('f'));
});

app.get('/graph_image', function(request, response) {

    graph.clearPrimitives();

    graph.createFunction("sin(x)");
    graph.createPoint(6, 4);
    graph.createLine(-8, 8, -4, -6);

    const image = graph.drawGraph();
    response.setHeader('Content-Type', 'image/png');
    response.send(image);
});


app.listen(3000, function() {
    console.log('Сервер работает.');
});
