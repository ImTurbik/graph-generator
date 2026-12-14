const form = document.querySelector('#settings');
const scale = document.querySelector('#scale');
const image = document.querySelector('#graph');
const error = document.querySelector('#error');
const list = document.querySelector('#primitives');

function showPrimitives(primitives){
    list.replaceChildren();
    for (const point of primitives){
        if (point.type === 'f' && !point.formula) continue;
        if (point.type === 'l' && point.id > point.link) continue;

        const item = document.createElement('li');
        if (point.type === 'p'){
            item.textContent = `Точка (${point.x}, ${point.y}) `;
        } else if (point.type === 'l'){
            const end = primitives.find(p => p.id === point.link);
            item.textContent = `Отрезок (${point.x}, ${point.y}) — (${end.x}, ${end.y}) `;
        } else {
            item.textContent = `Функция y = ${point.formula} `;
        }

        const button = document.createElement('button');
        button.name = 'id';
        button.value = point.id;
        button.textContent = 'Удалить';
        item.append(button);
        list.append(item);
    }
}

function updateGraph(graph){
    showPrimitives(graph.primitives);
    scale.textContent = `Масштаб (пикс. на единицу): X ${graph.scaleX.toLocaleString('ru-RU', {maximumSignificantDigits: 5})}, Y ${graph.scaleY.toLocaleString('ru-RU', {maximumSignificantDigits: 5})}`;
    image.src = '/graph_image?t=' + Date.now();
}

async function loadGraph(){
    try {
        const response = await fetch('/graph_parameters', {cache: 'no-store'});
        const graph = await response.json();
        const values = {width: graph.width, height: graph.height, ...graph.limits};
        for (const name in values) form.elements[name].value = values[name];
        form.elements.show.checked = graph.grid.show;
        form.elements.showDebug.checked = graph.showDebug;
        updateGraph(graph);
        document.querySelector('#controls').inert = false;
    } catch {
        error.textContent = 'Не удалось загрузить график. Обновите страницу.';
    }
}

async function save(target, button){
    const data = new FormData(target, button);
    const message = target === form ? document.querySelector('#settings-error') : error;
    message.textContent = '';
    if (button) button.disabled = true;
    try {
        const response = await fetch(target.action, {
            method: 'POST',
            headers: {Accept: 'application/json'},
            body: new URLSearchParams(data)
        });
        if (!response.ok){
            message.textContent = response.status === 400 || response.status === 404
                ? await response.text() : 'Не удалось обновить график.';
            return;
        }
        updateGraph(await response.json());
        if (target !== form) target.reset();
    } catch {
        message.textContent = 'Не удалось обновить график.';
    } finally {
        if (button) button.disabled = false;
    }
}

let timer;
document.addEventListener('invalid', event => {
    const field = event.target;
    const message = field.form === form ? document.querySelector('#settings-error') : error;
    if (field.name === 'width' || field.name === 'height'){
        message.textContent = 'Ширина и высота должны быть целыми числами от 1 до 2000.';
    } else {
        message.textContent = field.name === 'formula' ? 'Введите формулу.' : 'Заполните все числовые поля формы.';
    }
}, true);

form.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
        if (form.checkValidity()) save(form);
    }, 400);
});

document.addEventListener('submit', event => {
    event.preventDefault();
    save(event.target, event.submitter);
});

image.onerror = () => {
    error.textContent = 'Не удалось загрузить изображение.';
};

loadGraph();
