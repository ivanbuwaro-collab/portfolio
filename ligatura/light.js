/* The lamp belongs to the sheet. Device motion is opt-in for this session
   and is never written to the sketch. Only the chosen lighting is retained. */
(() => {
  'use strict';
  const el=id=>document.getElementById(id);
  const pressed=(button,on)=>button.setAttribute('aria-pressed',String(on));
  const limit=angle=>Math.max(-85,Math.min(85,Math.round(angle)));
  function create({apply,save,announce,reduced,busy}) {
    const bar=el('lightBar'),play=el('lightPlay'),tilt=el('lightTilt'),slider=el('lightAngle');
    const styles={soft:el('softLight'),hard:el('hardLight'),mixed:el('mixedLight'),silhouette:el('silhouetteLight')};
    const state={angle:-32,style:'mixed'};
    let litStyle=state.style;
    let frame=0,token=0,monitoring=false,reference=null,timeout=0;
    let calibrated=false,target=0,touched=false,introAngle=null;
    tilt.hidden=!(window.isSecureContext && window.DeviceOrientationEvent &&
      (navigator.maxTouchPoints>0 || window.matchMedia('(pointer: coarse)').matches));

    function refresh() {
      slider.value=String(state.angle);
      slider.style.setProperty('--fill',((state.angle+85)/170*100)+'%');
      slider.setAttribute('aria-valuetext',state.angle+'°');
      for(const [key,button] of Object.entries(styles))pressed(button,state.style===key);
    }
    function setLight(deg,style=state.style) {
      const next=limit(deg);
      if(!Number.isFinite(next)||(state.angle===next&&state.style===style))return;
      state.angle=next;state.style=style;
      if(style!=='silhouette')litStyle=style;
      refresh();apply();
    }
    function relight(){
      if(state.style!=='silhouette')return;
      setLight(state.angle,litStyle);
      save();
    }
    function stop(){
      token++;
      introAngle=null;
      cancelAnimationFrame(frame);frame=0;
      clearTimeout(timeout);
      window.removeEventListener('deviceorientation',readTilt);
      monitoring=calibrated=false;reference=null;
      pressed(tilt,false);pressed(play,false);
      play.setAttribute('aria-label','Двигать свет');play.title='Двигать свет';
    }
    function sweep(intro=false) {
      if(bar.hidden || document.hidden || (intro && (state.style==='silhouette' || reduced.matches || touched || frame || monitoring)))return;
      stop();
      relight();
      let start=performance.now(),previous=start;
      const initial=state.angle;
      if(intro)introAngle=initial;
      const phase=Math.asin(initial/85);
      let last=-100;
      pressed(play,true);
      play.setAttribute('aria-label','Остановить свет');play.title='Остановить свет';
      function step(now){
        if(busy()){
          start+=now-previous;previous=now;
          frame=requestAnimationFrame(step);return;
        }
        previous=now;
        const t=now-start;
        if(intro && t>=2750){setLight(initial);stop();return}
        if(now-last>=30){
          last=now;
          // One gentle pass on a fresh swatch. Continuous motion is explicit.
          if(intro)setLight(initial+((initial<0?54:-54)-initial)*(.5-.5*Math.cos(t*Math.PI*2/2750)));
          else setLight(85*Math.sin(phase+t/1660));
        }
        frame=requestAnimationFrame(step);
      }
      frame=requestAnimationFrame(step);
    }
    function unavailable(){
      stop();announce('Наклон недоступен. Двигай ползунок света под листом.');
    }
    function follow(){
      frame=0;
      if(!monitoring||busy())return;
      const delta=target-state.angle;
      if(Math.abs(delta)<1.5)return;
      setLight(state.angle+delta*.38);
      frame=requestAnimationFrame(follow);
    }
    function readTilt(e){
      if(!monitoring||!Number.isFinite(e.gamma)||!Number.isFinite(e.beta))return;
      const rotation=window.screen?.orientation?.angle ?? window.orientation ?? 0;
      // Project the gravity vector onto the screen's horizontal axis. This
      // avoids a jump in gamma as the user brings the phone past vertical.
      const r=Math.PI/180,b=e.beta*r,g=e.gamma*r;
      const side=Math.sin(g)*Math.cos(b)*Math.cos(rotation*r)+Math.sin(b)*Math.sin(rotation*r);
      const roll=Math.asin(Math.min(1,Math.max(-1,side)))/r;
      if(!calibrated){clearTimeout(timeout);calibrated=true;announce('Медленно наклони телефон влево или вправо.')}
      if(busy()){reference=null;return}
      // Only a usable sensor reading should switch a silhouette back to light.
      relight();
      if(!reference||reference.rotation!==rotation)reference={rotation,roll,angle:state.angle};
      const delta=roll-reference.roll;
      target=limit(reference.angle+Math.sign(delta)*Math.max(0,Math.abs(delta)-.9)*4);
      if(!frame)frame=requestAnimationFrame(follow);
    }
    async function enableTilt(){
      touched=true;
      if(monitoring){stop();save();return}
      stop();
      monitoring=true;pressed(tilt,true);
      const epoch=token, Motion=window.DeviceOrientationEvent;
      try{
        if(!Motion){unavailable();return}
        if(typeof Motion.requestPermission==='function'){
          const permission=await Motion.requestPermission();
          if(token!==epoch)return;
          if(permission!=='granted'){unavailable();return}
        }
        window.addEventListener('deviceorientation',readTilt);
        timeout=setTimeout(()=>{if(token===epoch&&!calibrated)unavailable()},2500);
      }catch{if(epoch===token)unavailable()}
    }
    function restore(settings){
      stop();
      if(Number.isFinite(settings?.angle))state.angle=limit(settings.angle);
      if(typeof settings?.style==='string' && Object.hasOwn(styles,settings.style))state.style=settings.style;
      const previous=state.style==='silhouette'?settings?.litStyle:state.style;
      litStyle=previous==='soft'||previous==='hard'?previous:'mixed';
      refresh();
    }
    function show(hasMetal,selected){
      if(!hasMetal&&!bar.hidden)stop();
      bar.hidden=!hasMetal;
      el('lightStyle').hidden=!selected;
    }
    slider.addEventListener('pointerdown',()=>{touched=true;stop();save()});
    slider.addEventListener('input',()=>{touched=true;stop();setLight(Number(slider.value),litStyle);save()});
    play.addEventListener('click',()=>{
      touched=true;
      if(frame&&!monitoring){stop();save()}else sweep();
    });
    tilt.addEventListener('click',enableTilt);
    for(const [name,button] of Object.entries(styles)){
      button.addEventListener('click',()=>{
        touched=true;
        // Keep a user-started sweep in phase when comparing lighting styles.
        if(name==='silhouette' && state.style===name){relight();return}
        if(name==='silhouette'||monitoring||introAngle!==null)stop();
        setLight(state.angle,name);save();
      });
    }
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
    window.addEventListener('pagehide',stop);
    reduced.addEventListener?.('change',()=>{if(reduced.matches)stop()});
    refresh();
    // Never save an intermediate frame of the automatic introductory sweep.
    const settings=()=>({
      angle:introAngle ?? state.angle,style:state.style,
      ...(state.style==='silhouette' && litStyle!=='mixed' ? {litStyle} : {})
    });
    return {state,settings,show,stop,restore,intro:()=>sweep(true)};
  }
  globalThis.MagneticLight={create};
})();
