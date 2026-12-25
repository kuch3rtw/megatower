import { focus } from './furnishings';

const pages = {
  board: [
    ['00 / Склад', '«Тихий груз»', 'До склада можно спуститься на лифте из холла. Найти груз и проверить, как его вынести.'],
    ['Komachi / Дом', 'Запасной выход', 'Из каморки можно попасть в холл через вентиляцию. Вход под кашпо у кровати.'],
  ],
  desk: [
    ['K-17 / Входящие', 'Смена в Komachi', 'Рэн, я на кухне до конца смены. Если пойдёшь к лифту, загляни в зал. Сегодня опять заходили со склада.'],
    ['K-17 / Черновик', 'Перед выходом', 'Проверить снаряжение в мастерской. Бумажную схему оставлю на стене.'],
  ],
};

export function inspect(id:keyof typeof pages, image:HTMLImageElement) {
  const panel=document.createElement('dialog');
  panel.className='inspection '+id;
  panel.setAttribute('aria-label',id==='desk'?'Экран компьютера':'Записи Рэна');
  const view=document.createElement('canvas');
  const [x,y]=focus(id);
  view.width=420; view.height=id==='desk' ? 200 : 310;
  view.getContext('2d')!.drawImage(image, x-210,y-view.height/2,420,view.height,0,0,420,view.height);
  const channel=document.createElement('small'), heading=document.createElement('h2');
  const body=document.createElement('p'), next=document.createElement('button'), close=document.createElement('button');
  let page=0;
  function show() {
    const [label,title,text]=pages[id][page];
    channel.textContent=label;
    heading.textContent=title;
    body.textContent=text;
    next.textContent=page ? '← Назад' : id==='desk' ? 'Черновик →' : 'Другая запись →';
  }
  show();
  next.onclick=()=>{page=1-page;show();};
  close.textContent='Закрыть';
  close.onclick=()=>panel.close();
  panel.append(view,channel,heading,body,next,close);
  panel.onclick=e=>{
    const r=panel.getBoundingClientRect();
    if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) {
      if (e.target===panel) panel.close();
    }
  };
  panel.onclose=()=>panel.remove();
  document.body.append(panel);
  panel.showModal();
}
