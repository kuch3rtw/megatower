import type { FirstJob, SpeakerPoint } from './first-job';
import type { Viewport } from './render/frame';

export function createDialogue(canvas:HTMLCanvasElement,job:FirstJob,onDelivery:()=>void) {
  const marker=document.createElement('button');
  marker.className='speech-mark';
  marker.hidden=true;
  marker.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 4h16q5 0 5 5v10q0 5-5 5h-5l-6 5v-5H8q-5 0-5-5V9q0-5 5-5Z"/><path d="M10 14h.1m5.9 0h.1m5.9 0h.1"/></svg>';
  canvas.after(marker);
  const objective=document.createElement('div');
  objective.className='objective';
  objective.setAttribute('role','status');
  document.querySelector('footer')!.append(objective);
  const panel=document.createElement('dialog');
  panel.className='conversation';
  panel.setAttribute('aria-labelledby','speaker-name');
  panel.innerHTML=`
    <div class="speaker"><canvas width="112" height="112" aria-hidden="true"></canvas>
      <div><small>KOMACHI</small><h2 id="speaker-name"></h2></div>
    </div>
    <p></p><div class="replies"><button></button><button></button></div>`;
  document.body.append(panel);
  const portrait=panel.querySelector('canvas')!;
  const [reply,close]=Array.from(panel.querySelectorAll('button'));
  close.onclick=()=>panel.close();

  function update(person:SpeakerPoint|undefined,view:Viewport) {
    const hidden=!person || panel.open;
    if (marker.hidden!==hidden) marker.hidden=hidden;
    if (!person || hidden) return;
    if (marker.dataset.who!==person.who) {
      marker.dataset.who=person.who;
      marker.setAttribute('aria-label','Поговорить · '+person.name);
    }
    marker.classList.toggle('lead',job.prompt===person.who);
    const x=view.left+person.u*view.scale, y=view.top+(person.v-132)*view.scale;
    marker.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-100%)';
  }

  function refresh() {
    objective.textContent=job.objective;
  }

  function talk(person:SpeakerPoint,view:Viewport) {
    const {who,name,u,v}=person;
    const {line,task,reply:answer}=job.dialogue(who);
    const c=portrait.getContext('2d')!;
    const ratio=canvas.width/canvas.clientWidth;
    const side=244*view.scale*ratio;
    c.clearRect(0,0,112,112);
    c.drawImage(canvas,(view.left+u*view.scale)*ratio-side/2,
      (view.top+v*view.scale)*ratio-side/2,side,side,0,0,112,112);
    panel.querySelector('small')!.textContent=task ? 'ЗАДАНИЕ · '+task.toUpperCase() : 'KOMACHI';
    panel.querySelector('h2')!.textContent=name;
    panel.querySelector('p')!.textContent=line;
    const handoff=who==='customer' && job.canDeliver;
    if (who==='cook') job.hearCook();
    reply.hidden=!answer;
    reply.textContent=answer ?? '';
    close.hidden=who==='cook' && !!answer;
    close.textContent=answer ? 'Позже' : 'Закрыть';
    reply.onclick=()=>{
      if (handoff && job.deliver()) {
        onDelivery();
        refresh();
        panel.querySelector('small')!.textContent='ТИХИЙ ГРУЗ · ВЫПОЛНЕНО';
        panel.querySelector('p')!.textContent=job.dialogue(who).line;
        reply.hidden=true;
        close.textContent='Закрыть';
        close.focus();
        return;
      }
      if (who==='customer' && !handoff) job.accept();
      panel.close();
    };
    panel.onclose=refresh;
    panel.showModal();
  }
  return {marker,update,talk,refresh,get open(){return panel.open;}};
}
