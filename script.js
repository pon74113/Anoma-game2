// Anoma Game by CatyCat v3 — Tankier player + visible health bar
(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;

  // HUD elements
  const scoreEl = document.getElementById('score');
  const hpEl = document.getElementById('hp');
  const waveEl = document.getElementById('wave');
  const killsEl = document.getElementById('kills');
  const weaponEl = document.getElementById('weapon');
  const sd = document.getElementById('stat-dmg');
  const sr = document.getElementById('stat-rof');
  const sm = document.getElementById('stat-multi');
  const sp = document.getElementById('stat-pierce');

  // Assets
  const playerImg = new Image(); playerImg.src = 'assets/player.jpg';

  // Utilities
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const rand=(a,b)=>a+Math.random()*(b-a);
  const dist2=(x1,y1,x2,y2)=>{const dx=x1-x2,dy=y1-y2;return dx*dx+dy*dy;};

  // Arena
  const bounds = {x: 32, y: 32, w: W-64, h: H-64};

  // State
  let time = 0, wave = 1, kills = 0, running = true;
  let score = 0;
  let spawnTimer = 0;
  let weaponSpawnTimer = 0; // every 10 seconds
  const maxZombies = 14;

  // Player (tanky)
  const player = {
    x: W/2, y: H/2, r: 18, speed: 3.3,
    hpMax: 200, hp: 200,        // higher HP
    armor: 0.6,                 // damage multiplier (0.6 = 40% reduction)
    regen: 0.02,                // hp per frame (~1.2/s)
    aimX: W/2, aimY: H/2, shooting: false, fireCooldown: 0, iFrame: 0,
    mode: 'BLASTER', dmg: 2, fireRate: 7, bulletSpeed: 9.5, pierce: 0, multishot: 1, spread: 0.07
  };

  const bullets=[], zombies=[], bloods=[], weapons=[];

  // Input
  const keys={}; let mx=W/2, my=H/2;
  window.addEventListener('keydown', e => { keys[e.code]=true; if (e.code==='Space') player.shooting = true; if (e.code==='KeyR') restart(); });
  window.addEventListener('keyup', e => { keys[e.code]=false; if (e.code==='Space') player.shooting = false; });
  canvas.addEventListener('mousedown', ()=>player.shooting=true);
  canvas.addEventListener('mouseup', ()=>player.shooting=false);
  canvas.addEventListener('mouseleave', ()=>player.shooting=false);
  canvas.addEventListener('mousemove', (e)=>{
    const r = canvas.getBoundingClientRect();
    mx = (e.clientX - r.left) * (canvas.width / r.width);
    my = (e.clientY - r.top) * (canvas.height / r.height);
  });

  function restart(){
    time=0; wave=1; kills=0; score=0; running=true;
    spawnTimer=0; weaponSpawnTimer=0;
    player.x=W/2; player.y=H/2; player.hp=player.hpMax; player.iFrame=0;
    player.mode='BLASTER'; player.dmg=2; player.fireRate=7; player.pierce=0; player.multishot=1; player.spread=0.07; player.bulletSpeed=9.5;
    bullets.length=0; zombies.length=0; weapons.length=0; bloods.length=0;
    updateHud();
  }

  function updateHud(){
    scoreEl.textContent = score|0;
    hpEl.textContent = Math.max(0, player.hp|0);
    waveEl.textContent = wave;
    killsEl.textContent = kills;
    weaponEl.textContent = player.mode;
    sd.textContent = player.dmg.toString();
    sr.textContent = `${player.fireRate}/s`;
    sm.textContent = player.multishot.toString();
    sp.textContent = player.pierce.toString();
  }

  function spawnZombie(){
    if (zombies.length >= maxZombies) return;
    const side = Math.floor(Math.random()*4);
    let x,y;
    if (side===0){ x=bounds.x-20; y=rand(bounds.y, bounds.y+bounds.h); }
    else if (side===1){ x=bounds.x+bounds.w+20; y=rand(bounds.y, bounds.y+bounds.h); }
    else if (side===2){ x=rand(bounds.x, bounds.x+bounds.w); y=bounds.y-20; }
    else { x=rand(bounds.x, bounds.x+bounds.w); y=bounds.y+bounds.h+20; }
    const hp = 2 + Math.floor(wave*0.45);
    const speed = rand(0.8, 1.4) + wave*0.02;
    zombies.push({x,y,r:16,hp,speed,bleed:0});
  }

  function spawnWeaponCrate(){
    const x = rand(bounds.x+40, bounds.x+bounds.w-40);
    const y = rand(bounds.y+40, bounds.y+bounds.h-40);
    const kinds = ['BLASTER+','LASER','ROCKET'];
    const type = kinds[Math.floor(Math.random()*kinds.length)];
    weapons.push({x,y,type,age:0});
  }

  function applyWeapon(type){
    if (type==='BLASTER+'){
      player.mode='BLASTER+'; player.dmg=4; player.fireRate=12; player.multishot=2; player.pierce=1; player.spread=0.08; player.bulletSpeed=10.2;
    } else if (type==='LASER'){
      player.mode='LASER'; player.dmg=1.6; player.fireRate=20; player.multishot=1; player.pierce=3; player.spread=0.02; player.bulletSpeed=12;
    } else if (type==='ROCKET'){
      player.mode='ROCKET'; player.dmg=3; player.fireRate=4; player.multishot=1; player.pierce=0; player.spread=0.01; player.bulletSpeed=8.5;
    }
    updateHud();
  }

  function shoot(){
    if (player.fireCooldown>0) return;
    const ang = Math.atan2(my - player.y, mx - player.x);
    if (player.mode==='ROCKET'){
      const vx = Math.cos(ang)*(player.bulletSpeed*0.7);
      const vy = Math.sin(ang)*(player.bulletSpeed*0.7);
      bullets.push({x:player.x,y:player.y,vx,vy,dmg: player.dmg*4, pierce:0, type:'rocket'});
    } else {
      const count=player.multishot, spread=player.spread, total=spread*(count-1);
      for (let i=0;i<count;i++){
        const a = ang - total/2 + spread*i;
        const vx = Math.cos(a)*player.bulletSpeed;
        const vy = Math.sin(a)*player.bulletSpeed;
        bullets.push({x:player.x,y:player.y,vx,vy,dmg: player.dmg, pierce: player.pierce, type:(player.mode==='LASER'?'laser':'bullet')});
      }
    }
    player.fireCooldown = Math.max(1, Math.round(60/player.fireRate));
  }

  function explode(x,y,r,dmg){
    bloods.push({x,y,r:r*0.9,t:0.9});
    for (let j=zombies.length-1;j>=0;j--){
      const z = zombies[j];
      if (dist2(x,y,z.x,z.y) < (r+z.r)*(r+z.r)){
        z.hp -= dmg;
        z.bleed=6;
        if (z.hp<=0){ zombies.splice(j,1); kills++; score += 10; }
      }
    }
  }

  function update(dt){
    if (!running) return;
    time += dt;

    // regen (tanky)
    player.hp = Math.min(player.hpMax, player.hp + player.regen * dt);

    // score over time
    score += 0.03 * dt;

    // spawn pacing
    spawnTimer -= dt;
    const spawnRate = Math.max(24, 90 - wave*4);
    if (spawnTimer <= 0){ spawnZombie(); spawnTimer = spawnRate; }
    if (time % 1500 < 16){ wave++; }

    // weapon crates
    weaponSpawnTimer -= dt;
    if (weaponSpawnTimer <= 0){ spawnWeaponCrate(); weaponSpawnTimer = 600; }

    // movement
    let dx=0, dy=0;
    if (keys['KeyA'] || keys['ArrowLeft']) dx-=1;
    if (keys['KeyD'] || keys['ArrowRight']) dx+=1;
    if (keys['KeyW'] || keys['ArrowUp']) dy-=1;
    if (keys['KeyS'] || keys['ArrowDown']) dy+=1;
    if (dx||dy){ const len=Math.hypot(dx,dy); dx/=len; dy/=len; player.x += dx*player.speed; player.y += dy*player.speed; }
    player.x = clamp(player.x, bounds.x+player.r, bounds.x+bounds.w-player.r);
    player.y = clamp(player.y, bounds.y+player.r, bounds.y+bounds.h-player.r);

    // shooting
    if (player.shooting) shoot();
    if (player.fireCooldown>0) player.fireCooldown -= 1;
    if (player.iFrame>0) player.iFrame -= 1;

    // bullets
    for (let i=bullets.length-1;i>=0;i--){
      const b=bullets[i];
      b.x+=b.vx; b.y+=b.vy;
      if (b.x<bounds.x-40||b.x>bounds.x+bounds.w+40||b.y<bounds.y-40||b.y>bounds.y+bounds.h+40){ bullets.splice(i,1); continue; }
      for (let j=zombies.length-1;j>=0;j--){
        const z=zombies[j];
        if (dist2(b.x,b.y,z.x,z.y) < (z.r+4)*(z.r+4)){
          if (b.type==='rocket'){ explode(b.x,b.y,54, player.dmg*6); bullets.splice(i,1); }
          else {
            z.hp -= b.dmg; z.bleed=6;
            if (z.hp<=0){ zombies.splice(j,1); kills++; score += 10; }
            if (b.pierce>0){ b.pierce-=1; } else { bullets.splice(i,1); }
          }
          break;
        }
      }
    }

    // zombies
    for (let i=zombies.length-1;i>=0;i--){
      const z=zombies[i];
      const a=Math.atan2(player.y-z.y, player.x-z.x);
      z.x += Math.cos(a)*z.speed; z.y += Math.sin(a)*z.speed;
      const rad=z.r+player.r-4;
      if (dist2(z.x,z.y, player.x,player.y) < rad*rad){
        // damage gated by i-frames
        if (player.iFrame <= 0){
          const raw = 4; // base damage per hit (lower than v2)
          const dmg = raw * player.armor; // reduced by armor
          player.hp -= dmg;
          player.iFrame = 28; // longer invulnerability
          if (player.hp <= 0){ player.hp = 0; running = false; }
        }
      }
      if (z.bleed>0) z.bleed -= 0.2;
    }

    // weapons
    for (let i=weapons.length-1;i>=0;i--){
      const w=weapons[i]; w.age+=1;
      if (dist2(w.x,w.y, player.x,player.y) < (player.r+14)*(player.r+14)){ applyWeapon(w.type); weapons.splice(i,1); continue; }
      if (w.age>900) weapons.splice(i,1);
    }

    updateHud();
  }

  function drawArena(){
    ctx.fillStyle='#0f1d34'; ctx.fillRect(bounds.x,bounds.y,bounds.w,bounds.h);
    ctx.strokeStyle='rgba(255,255,255,0.05)'; ctx.lineWidth=1;
    for (let x=bounds.x; x<=bounds.x+bounds.w; x+=48){ ctx.beginPath(); ctx.moveTo(x,bounds.y); ctx.lineTo(x,bounds.y+bounds.h); ctx.stroke(); }
    for (let y=bounds.y; y<=bounds.y+bounds.h; y+=48){ ctx.beginPath(); ctx.moveTo(bounds.x,y); ctx.lineTo(bounds.x+bounds.w,y); ctx.stroke(); }
  }

  function render(){
    ctx.clearRect(0,0,W,H);
    ctx.fillStyle='#091025'; ctx.fillRect(0,0,W,H);
    drawArena();

    // blood
    for (let i=bloods.length-1;i>=0;i--){
      const b=bloods[i];
      ctx.beginPath(); ctx.fillStyle=`rgba(200,30,30,${Math.max(0,b.t*0.5)})`;
      ctx.arc(b.x,b.y,b.r,0,Math.PI*2); ctx.fill();
      b.t-=0.004; if (b.t<=0) bloods.splice(i,1);
    }

    // weapons
    weapons.forEach(w=>{
      ctx.save(); ctx.translate(w.x,w.y);
      const glow=0.6+Math.sin(w.age*0.1)*0.4;
      ctx.fillStyle=`rgba(255,210,120,${glow})`;
      ctx.beginPath(); ctx.arc(0,0,14,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#0b1320'; ctx.font='bold 11px system-ui'; ctx.textAlign='center'; ctx.textBaseline='middle';
      const label = w.type==='BLASTER+'?'B+':(w.type==='LASER'?'L':'R'); ctx.fillText(label,0,1);
      ctx.restore();
    });

    // zombies
    zombies.forEach(z=>{
      ctx.fillStyle='#86e07a'; ctx.beginPath(); ctx.arc(z.x,z.y,z.r,0,Math.PI*2); ctx.fill();
      if (z.bleed>0){ ctx.strokeStyle=`rgba(240,50,50,${z.bleed/6})`; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(z.x,z.y,z.r-2,0,Math.PI*2); ctx.stroke(); }
      ctx.fillStyle='#102040'; ctx.beginPath(); ctx.arc(z.x-5,z.y-4,3,0,Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.arc(z.x+5,z.y-4,3,0,Math.PI*2); ctx.fill();
    });

    // bullets
    bullets.forEach(b=>{
      if (b.type==='rocket'){ ctx.fillStyle='#ff9d76'; }
      else if (b.type==='laser'){ ctx.fillStyle='#7ee7ff'; }
      else { ctx.fillStyle='#ffd46b'; }
      ctx.beginPath(); ctx.arc(b.x,b.y,3,0,Math.PI*2); ctx.fill();
    });

    // player shadow + sprite
    ctx.fillStyle='rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(player.x, player.y+player.r-8, 14, 6, 0, 0, Math.PI*2); ctx.fill();
    ctx.save(); const ang=Math.atan2(my-player.y, mx-player.x); ctx.translate(player.x,player.y); ctx.rotate(ang);
    ctx.drawImage(playerImg, -player.r, -player.r, player.r*2, player.r*2); ctx.fillStyle='#b7c6ef'; ctx.fillRect(0,-3, 22,6); ctx.restore();

    // On-player health bar
    const bw = 44, bh = 6;
    ctx.fillStyle='rgba(255,255,255,0.2)'; ctx.fillRect(player.x - bw/2, player.y - player.r - 18, bw, bh);
    ctx.fillStyle='#7CFC9D'; ctx.fillRect(player.x - bw/2, player.y - player.r - 18, bw*(player.hp/player.hpMax), bh);
    ctx.strokeStyle='rgba(0,0,0,0.5)'; ctx.strokeRect(player.x - bw/2 + 0.5, player.y - player.r - 18 + 0.5, bw-1, bh-1);

    if (!running){ ctx.fillStyle='rgba(0,0,0,0.55)'; ctx.fillRect(0,0,W,H); ctx.fillStyle='#fff'; ctx.font='700 28px system-ui'; ctx.textAlign='center'; ctx.fillText('Game Over — กด R เพื่อเริ่มใหม่', W/2, H/2); ctx.textAlign='start'; }
  }

  let last=performance.now();
  function loop(now){ const dt=(now-last)/(1000/60); last=now; update(dt*60/16.6667); render(); requestAnimationFrame(loop); }
  restart(); requestAnimationFrame(loop);
})();