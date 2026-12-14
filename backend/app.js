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
            this.showDebug = false;

            this.width = 1200;
            this.height = 800;

            this.grid = {
                show: true
            };

            this.limits = {
                xMin: -15,
                xMax: 15,
                yMin: -10,
                yMax: 10
            }

            this.scaleX = this.width / (this.limits.xMax - this.limits.xMin);
            this.scaleY = this.height / (this.limits.yMax - this.limits.yMin);
    }

    getPrimitives(type){
        return type ? this.primitives.filter(point => point.type === type) : this.primitives;
    }

    createPoint(x, y){
        this.primitives.push({x: x, y: y, id: this.nextNumber, link: 0, type: "p"});
        this.nextNumber += 1;
    }

    createLine(x1, y1, x2, y2){
        if (x1 === x2 && y1 === y2){
            return;
        }
        this.primitives.push({x: x1, y: y1, id: this.nextNumber, link: this.nextNumber + 1, type: "l"});
        this.primitives.push({x: x2, y: y2, id: this.nextNumber + 1, link: this.nextNumber, type: "l"});
        this.nextNumber += 2;
    }

    lineVisible(x1, y1, x2, y2){
        const {xMin, xMax, yMin, yMax} = this.limits;
        const left = Math.max(xMin, Math.min(x1, x2));
        const right = Math.min(xMax, Math.max(x1, x2));
        if (left > right) return false;

        // У вертикального отрезка достаточно проверить границы по Y.
        if (x1 === x2){
            return Math.max(y1, y2) >= yMin && Math.min(y1, y2) <= yMax;
        }

        // Находим высоту отрезка на левом и правом краях видимой части.
        const k = (y2 - y1) / (x2 - x1);
        const yLeft = y1 + k * (left - x1);
        const yRight = y1 + k * (right - x1);
        return Math.max(yLeft, yRight) >= yMin && Math.min(yLeft, yRight) <= yMax;
    }

    createFunction(str, updating = false){
        if (!str || str.length > 100) throw new Error('Неверная формула');
        const formula = math.parse(str);
        const functions = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sqrt', 'abs', 'log', 'log10', 'exp'];
        // Проверяем каждую часть формулы перед вычислением.
        formula.traverse(node => {
            if (node.isParenthesisNode) return;
            if (node.isConstantNode && Number.isFinite(node.value)) return;
            if (node.isOperatorNode && ['+', '-', '*', '/', '^'].includes(node.op)) return;
            if (node.isSymbolNode && ['x', 'pi', 'e'].includes(node.name)) return;
            if (node.isSymbolNode && functions.includes(node.name)) return;
            if (node.isFunctionNode && node.fn.isSymbolNode && functions.includes(node.name)) return;
            throw new Error('Неверная формула');
        });
        const compiled = formula.compile();
        const points = [];
        const first = this.nextNumber;
        const {xMin, xMax} = this.limits;
        const count = Math.max(20, Math.ceil(this.width / 2));
        for (let i = 0; i <= count; i++){
            const x = i === count ? xMax : xMin + (xMax - xMin) * (i / count);
            const value = compiled.evaluate({x});
            const y = Number.isFinite(value) ? value : NaN;
            points.push({x, y, id: first + i, link: first + i + 1, type: "f"});
        }
        if (!updating && !points.some(point => Number.isFinite(point.y))) throw new Error('Нет значений');
        points[0].formula = str;
        points[count].link = first;
        this.primitives.push(...points);
        this.nextNumber += points.length;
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

        ctx.beginPath();
        ctx.strokeStyle = '#d6dbe2';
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

        if (this.grid.show) ctx.stroke();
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
                    ctx.beginPath();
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
                    if (nextP && nextP.id > primitive.id && Number.isFinite(primitive.y) && Number.isFinite(nextP.y)){
                        ctx.beginPath();
                        ctx.moveTo(x, y);
                        ctx.lineTo(this.convertX(nextP.x), this.convertY(nextP.y));
                        ctx.stroke();
                    }
                    break;
                default:
                    break;
            }
            if (this.showDebug && Number.isFinite(y) && (primitive.type !== 'f' || primitive.id % 40 === 0)){
                ctx.beginPath();
                ctx.fillStyle = '#000000';
                ctx.arc(x, y, 4, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = '#ff0000';
                ctx.font = '10px Arial';
                ctx.fillText(primitive.id, x + shiftId, y - shiftId);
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

function sendGraph(request, response){
    if (request.method === 'POST' && request.get('Accept') !== 'application/json'){
        return response.redirect('/');
    }
    response.json({...graph, primitives: graph.getPrimitives()});
}

app.get('/graph_parameters', sendGraph);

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

    if (![width, height].every(size => Number.isInteger(size) && size >= 1 && size <= 2000)){
        return response.status(400).send('Ширина и высота должны быть целыми числами от 1 до 2000.');
    }
    if (![xMin, xMax, yMin, yMax].every(value => Math.abs(value) <= 1000000)){
        return response.status(400).send('Введите границы осей от −1 000 000 до 1 000 000.');
    }
    if (xRange <= 0 || yRange <= 0){
        return response.status(400).send('На каждой оси значение «от» должно быть меньше значения «до».');
    }
    if (xRange < 0.000001 || yRange < 0.000001){
        return response.status(400).send('Интервал на каждой оси должен быть не меньше 0,000001.');
    }

    const updateFunctions = graph.width !== width || graph.limits.xMin !== xMin || graph.limits.xMax !== xMax;
    graph.width = width;
    graph.height = height;
    graph.limits = {xMin, xMax, yMin, yMax};
    graph.grid.show = show;
    graph.showDebug = fields.showDebug === 'on';
    graph.scaleX = scaleX;
    graph.scaleY = scaleY;
    if (updateFunctions){
        const functions = graph.primitives.filter(point => point.formula);
        for (const point of functions){
            graph.deletePoint(point.id);
            graph.createFunction(point.formula, true);
        }
    }
    sendGraph(request, response);
});

app.get('/graph_primitives', function(request, response) {
    response.json(graph.getPrimitives());
});

app.post('/graph_primitives', express.urlencoded({extended: false}), function(request, response) {
    const fields = request.body || {};
    if (fields.type === 'f'){
        try {
            graph.createFunction(fields.formula.trim());
        } catch {
            return response.status(400).send('Проверьте формулу и её область определения. Пример — sin(x).');
        }
    } else {
        const names = ['x', 'y', 'x2', 'y2'];
        const [x, y, x2, y2] = names.map(name => {
            const value = fields[name];
            return typeof value === 'string' && value.trim() ? Number(value) : NaN;
        });
        const {xMin, xMax, yMin, yMax} = graph.limits;
        const coords = fields.type === 'p' ? [x, y] : [x, y, x2, y2];
        if (!coords.every(value => Math.abs(value) <= 1000000)){
            return response.status(400).send('Введите координаты от −1 000 000 до 1 000 000.');
        }
        if (fields.type === 'p'){
            if (x < xMin || x > xMax || y < yMin || y > yMax){
                return response.status(400).send('Точка за пределами графика. Измените координаты или границы осей.');
            }
            graph.createPoint(x, y);
        } else if (fields.type === 'l'){
            if (x === x2 && y === y2){
                return response.status(400).send('Концы отрезка должны отличаться.');
            }
            if (!graph.lineVisible(x, y, x2, y2)){
                return response.status(400).send('Отрезок за пределами графика. Измените координаты или границы осей.');
            }
            graph.createLine(x, y, x2, y2);
        } else {
            return response.status(400).send('Неизвестный тип примитива.');
        }
    }
    sendGraph(request, response);
});

app.post('/graph_primitives/delete', express.urlencoded({extended: false}), function(request, response) {
    if (!graph.deletePoint(Number(request.body?.id))){
        return response.status(404).send('Примитив не найден. Обновите страницу.');
    }
    sendGraph(request, response);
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

    const image = graph.drawGraph();
    response.setHeader('Content-Type', 'image/png');
    response.send(image);
});


app.listen(3000, function() {
    console.log('Сервер работает.');
});
