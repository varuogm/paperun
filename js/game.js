'use strict';

const get = id => document.getElementById(id);
const scene = get('scene');
const street = createStreet(scene);
const radar = createRadar(get('radar'));
const overview = createRadar(get('overview'), true);
const dialog = document.querySelector('dialog');
const effects = get('flight').getContext('2d');
const total = route.stops.length;
const results = [];
const PLAY_URL = 'https://manupatel007.github.io/paperun/';
const ideal = 8.65;
const reactionHold = 1.18;
const aimAssistMs = 1800;
const landings = {
  slide: 'Under the gate!', hook: 'Handle catch!', skip: 'Through the door!',
  bank: 'Doorstep bounce!', rail: 'Rail flip!', loft: 'Over the rail!',
  catch: 'Hand delivered!', sixer: 'What a catch!', tray: 'Tea time!'
};
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let width, height, shot;
let gesture = null;
let requestsMet = 0;
let skillPoints = 0;
let events = new Map();
let eventsWon = 0;
let streetPoints = 0;
let lastHighlight = -4;
let highlights = 0;
let response = null;
let mode = 'menu';
let time = 0;
let travel = 0;
let stopIndex = 0;
let hits = 0;
let perfects = 0;
let streak = 0;
let chain = 0;
let longestChain = 0;
let velocity = 0;
let cueIndex = 0;
let score = 0;
let speed = 3.45;
let landed = [];
let messageUntil = 0;
let finishAt = 0;
let menuPainted = false;
let record = 0;
let muted = false;
let tripId = trips.defaultId;
let routesDone = 0;
let runCounted = false;

function activeTrip() {
  return trips.get(tripId);
}

try {
  record = Number(localStorage.getItem('paperun.streetBest') ?? localStorage.getItem('paperun.rushBest')) || 0;
  muted = localStorage.getItem('paperun.muted') === 'true';
  routesDone = Number(localStorage.getItem('paperun.routesDone')) || 0;
} catch {}

function saveSettings() {
  try {
    localStorage.setItem('paperun.streetBest', record);
    localStorage.setItem('paperun.muted', muted);
    localStorage.setItem('paperun.routesDone', routesDone);
  } catch {}
}

function applyTripTheme() {
  const t = activeTrip();
  street.setTheme?.({night: t.night, ghosts: t.ghosts, diwali: t.id === 'night'});
  document.body.classList.toggle('night-mode', t.night);
}

function tripButton(id, nextLabel) {
  const t = trips.get(id);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'trip-opt' + (t.night ? ' night' : '');
  const label = t.shortLabel ?? t.menuLabel;
  btn.textContent = nextLabel ? `Next: ${label}` : label;
  btn.onclick = () => {
    dialog.close();
    startRoute(id);
  };
  return btn;
}

function refreshTripUI() {
  const extras = ['express', 'night'].filter(id => trips.unlocked(id, routesDone));
  const menu = get('trip-menu');
  menu.replaceChildren();
  if (mode === 'menu' && extras.length) {
    menu.hidden = false;
    const row = document.createElement('div');
    row.className = 'trip-opts';
    for (const id of extras) row.appendChild(tripButton(id, false));
    menu.appendChild(row);
  } else menu.hidden = true;

  const row = get('trip-buttons');
  row.replaceChildren();
  const offer = mode === 'over' ? extras.filter(id => id !== tripId) : [];
  for (const id of offer) row.appendChild(tripButton(id, true));
  get('trip-next').hidden = !offer.length;
}

function updateSound() {
  get('audio').setAttribute('aria-label', muted ? 'Enable sound' : 'Mute sound');
  get('audio').querySelector('use').setAttribute('href', muted ? '#mute' : '#sound');
}

function resize() {
  cancelGesture();
  width = innerWidth;
  height = innerHeight;
  const scale = Math.min(2, devicePixelRatio, 2200 / width);
  effects.canvas.width = Math.round(width * scale);
  effects.canvas.height = Math.round(height * scale);
  effects.setTransform(scale, 0, 0, scale, 0, 0);
  street.resize(width, height, scale);
  dialogue.measure();
  art.texture(get('grain'), Math.min(width, 1900), Math.min(height, 1200));
  menuPainted = false;
  draw();
}

function updateScore() {
  get('score').textContent = score + ' pts';
  get('delivered').textContent = `${hits}/${total}`;
  get('chain').textContent = chain >= 3 ? 'Rush 2\u00d7' : 'Rush';
  get('rush').classList.toggle('active', chain >= 3);
  get('rush').setAttribute('aria-label', chain >= 3 ? 'Double points active' : `${chain} of 3 perfect throws to double points`);
  Array.from(get('cells').children).forEach((cell, index) => cell.classList.toggle('lit', chain > index));
}

function routeUI(home) {
  cancelGesture();
  get('request').hidden = true;
  get('film').hidden = true;
  get('game').style.setProperty('--focus', 0);
  get('game').classList.remove('trick');
  response = null;
  dialogue.hide();
  get('navigation').hidden = home;
  get('rush').hidden = home;
  get('game').classList.toggle('riding', !home);
  get('menu').hidden = get('record').hidden = get('info').hidden = get('shade').hidden = !home;
  get('stop').hidden = get('score').hidden = get('collected').hidden = get('guide').hidden = home;
  get('feedback').hidden = true;
  get('best').textContent = record;
  updateScore();
}

function showMenu() {
  dialog.close();
  mode = 'menu';
  tripId = trips.defaultId;
  applyTripTheme();
  travel = route.stops[0].distance - 7.25;
  shot = null;
  landed = [];
  stopIndex = 0;
  sound.play(false);
  routeUI(true);
  refreshTripUI();
  document.activeElement.blur();
}

function shareHook() {
  if (perfects === total) return 'Flawless morning. Match it if you can.';
  if (hits === total) return 'Every paper landed — go for perfect throws.';
  if (perfects === 0 && hits >= total - 2) return 'So close, zero perfects. Can you beat mine?';
  if (perfects === 0) return 'Chaos delivery. Think you can beat mine?';
  if (hits < total - 3) return 'Rough route today. Bet you can do better.';
  return 'Can you beat mine?';
}

function shareMessage() {
  const scoreBit = score >= record ? `Best: ${score}` : `${score} pts`;
  const stats = `${hits}/${total} delivered · ${perfects} perfect · ${scoreBit}`;
  return `${activeTrip().shareTag} 🗞️\n\n${stats}\n\n${shareHook()}\n👉 ${PLAY_URL}`;
}

function showPanel(state) {
  cancelGesture();
  mode = state;
  sound.play(false);
  if (state === 'over' && !runCounted) {
    runCounted = true;
    routesDone++;
    saveSettings();
  }
  const help = state === 'help';
  if (help) dialogue.preview(muted);
  const paused = state === 'paused';
  get('share-x').hidden = state !== 'over';
  const done = perfects === total ? 'Perfect route!' : hits === total ? 'All delivered!' : 'Route complete';
  const title = help ? 'How to play' : paused ? 'Route paused' : `${activeTrip().title} · ${done}`;
  get('heading').textContent = title;
  get('instructions').hidden = !help;
  get('results').hidden = help;
  dialog.classList.toggle('with-map', !help);
  if (!help) overview(route.pose(travel), travel, results);
  get('primary').textContent = help ? 'Start Route' : paused ? 'Resume' : 'Ride Again';
  get('total').textContent = score + ' pts';
  const newBest = state === 'over' && score > record;
  if (newBest) {
    record = score;
    saveSettings();
  }
  const best = newBest ? 'New best!' : `Best: ${record}`;
  get('summary').textContent = `${hits}/${total} delivered  \u00b7  ${perfects} perfect  \u00b7  ${best}`;
  get('highlight').textContent = longestChain >= 3 ? `Longest perfect chain: ${longestChain}` : 'Chain 3 perfect throws for double points';
  get('specials').textContent = `Requests ${requestsMet}/${route.requestCount}  \u00b7  Skill bonus +${skillPoints}`;
  get('events').textContent = `Street events ${eventsWon}/${streetEvents.count}  \u00b7  Bonus +${streetPoints}`;
  refreshTripUI();
  dialog.showModal();
}

function resume(restart = false) {
  dialog.close();
  mode = 'playing';
  document.activeElement.blur();
  sound.play(!muted, restart);
}

function startRoute(nextTrip = tripId) {
  tripId = nextTrip;
  runCounted = false;
  const t = activeTrip();
  applyTripTheme();
  travel = route.stops[0].distance - 15.4;
  results.length = 0;
  speed = t.speed[0];
  shot = null;
  landed = [];
  hits = perfects = score = streak = stopIndex = messageUntil = finishAt = 0;
  chain = longestChain = cueIndex = 0;
  requestsMet = skillPoints = 0;
  events = streetEvents.schedule(events);
  eventsWon = streetPoints = highlights = 0;
  lastHighlight = -4;
  velocity = speed;
  resume(true);
  routeUI(false);
  draw();
}

function target() {
  const { number, balcony, distance, request, resident } = route.stops[stopIndex];
  const across = balcony ? -4.61 : -5.48;
  const high = balcony ? 4.73 : 1.16;
  const ahead = distance - travel;
  const screen = street.project(across, high, ahead);
  const radius = Math.max(24, Math.min(screen.scale * .68, height * .078));
  const green = Math.abs(ahead - ideal) <= activeTrip().green;
  return { ...screen, radius, green, ahead, across, high, number, balcony, distance, request, resident, event: events.get(stopIndex) };
}

function contact(goal, hit, offset, rise) {
  const { number, balcony } = goal;
  const center = goal.distance;
  const direction = offset < 0 ? -1 : 1;
  const position = center + offset * 1.02;
  const low = rise > .18 || (Math.abs(rise) <= .18 && number % 2 === 1);
  if (!hit) return { kind: 'miss', position, across: goal.across, high: goal.high - rise * .65, rotation: .21, tilt: 1 };
  if (balcony) {
    return low
      ? { kind: 'rail', position, across: -4.54, high: art.railTop + .06, rotation: -.16, tilt: .52 }
      : { kind: 'loft', position, across: -4.57, high: 4.9 - rise * .34, rotation: .12, tilt: .84 };
  }
  const gate = art.gateLayout(number);
  if (gate.open && Math.abs(offset) < .72) {
    return { kind: 'skip', position, across: -5, high: art.threshold + .06, rotation: -.28, tilt: .45 };
  }
  if (low) {
    return { kind: 'slide', position, across: -5, high: art.threshold + .06, rotation: -.09, tilt: .34 };
  }
  if (Math.abs(Math.abs(offset) - gate.handle) < .43) {
    return { kind: 'hook', position: center + direction * gate.handle, across: -5.6, high: art.handleHeight, rotation: direction * .06, tilt: 1 };
  }
  return { kind: 'bank', position, across: -5.6, high: goal.high - rise * .65, rotation: -.12, tilt: .95 };
}

function watchingLanding() {
  return response && time - response.at < reactionHold;
}

function canThrow() {
  return mode === 'playing' && !shot && !watchingLanding() && stopIndex < total && route.stops[stopIndex].distance - travel <= 16;
}

function launch(paper) {
  response = null;
  dialogue.hide();
  const event = events.get(stopIndex);
  const streetBonus = streetEvents.reward(event, paper);
  const firstRush = chain === 2 && highlights === 0;
  const trick = paper.perfect && (paper.special || streetBonus > 0 || firstRush);
  const cinematic = trick && stopIndex - lastHighlight >= 3 && highlights < 3 && !reducedMotion.matches;
  if (cinematic) {
    lastHighlight = stopIndex;
    highlights++;
    get('shot-name').textContent = streetBonus ? event.title : paper.special ? landings[paper.kind] : 'Morning Rush!';
  }
  shot = { ...paper, release: time, speed: velocity, index: stopIndex, cinematic, streetBonus, event };
  sound.launch(cinematic);
}

function throwPaper(event, aim = 0, goal) {
  if (!canThrow() || gesture) return;
  goal ??= target();
  const errorX = event ? (event.clientX - goal.left) / goal.radius : (ideal - goal.ahead) / 1.45;
  const errorY = event ? (event.clientY - goal.top) / goal.radius : 0;
  const accuracy = Math.hypot(errorX, errorY);
  const hit = goal.ahead <= 13.8 && accuracy <= 1.12;
  const perfect = hit && goal.green && (!event || accuracy <= .65);
  const error = hit ? null : goal.ahead > 13.8 || (!event && goal.ahead > ideal) ? 'Too early' : event ? 'Off target' : 'Too late';
  const offset = Math.max(-2.5, Math.min(2.5, errorX));
  const rise = event ? Math.max(-2, Math.min(2, errorY)) : aim;
  launch({
    duration: goal.balcony ? .52 : .43, hit, perfect, error,
    number: goal.number, balcony: goal.balcony, direction: offset < 0 ? -1 : 1,
    ...contact(goal, hit, offset, rise)
  });
}

function cancelGesture() {
  const pointer = gesture?.pointer;
  gesture = null;
  if (pointer != null && scene.hasPointerCapture(pointer)) scene.releasePointerCapture(pointer);
}

function updateGesture(event) {
  if (gesture?.pointer !== event.pointerId) return;
  if (event.clientX !== gesture.x || event.clientY !== gesture.y) {
    gesture.moved = event.timeStamp;
    gesture.preview = null;
  }
  gesture.x = event.clientX;
  gesture.y = event.clientY;
  const length = Math.hypot(gesture.left - gesture.x, gesture.top - gesture.y);
  gesture.active ||= length >= gesture.threshold;
  gesture.cancel = gesture.active && gesture.top - gesture.y < gesture.threshold;
}

function predict(goal) {
  const input = throwing.input(gesture, performance.now(), goal);
  return throwing.solve(goal, input, velocity, ideal);
}

function releaseGesture() {
  const current = gesture;
  if (!current) return;
  const valid = canThrow() && current.index === stopIndex && !current.cancel;
  const plan = valid && current.active ? current.preview ?? predict(target()) : null;
  cancelGesture();
  if (!valid) return;
  if (plan) launch(plan);
  else {
    const quick = performance.now() - current.start < 230;
    throwPaper({clientX:current.left, clientY:current.top}, 0, quick ? current.goal : target());
  }
}

function settle(paper) {
  cancelGesture();
  const hit = paper?.hit;
  const previous = chain;
  chain = paper?.perfect ? chain + 1 : 0;
  longestChain = Math.max(chain, longestChain);
  let verdict = paper?.error ?? 'Missed stop';
  let detail = previous >= 3 ? 'Rush ended' : stopIndex === total - 1 ? 'End of route' : 'Next paper ready';
  if (hit) {
    hits++;
    if (paper.perfect) perfects++;
    const base = (paper.perfect ? 150 : 100) + Math.min(5, streak) * 10;
    const extra = paper.special ? throwing.bonus : paper.launch ? throwing.skill : 0;
    if (paper.special) requestsMet++;
    skillPoints += extra;
    const eventReward = paper.streetBonus || 0;
    if (eventReward) eventsWon++;
    streetPoints += eventReward;
    const reward = Math.round(((chain >= 3 ? base * 2 : base) + extra + eventReward) * activeTrip().points);
    score += reward;
    streak++;
    verdict = chain === 3 ? 'Morning Rush!' : chain ? 'Perfect!' : 'Delivered!';
    const combo = chain >= 3 ? `${chain} perfect \u00b7 ` : previous >= 3 ? 'Rush ended \u00b7 ' : '';
    detail = `${combo}${landings[paper.kind]}  +${reward}`;
    if (paper.streetBonus) {
      verdict = paper.event.title;
      detail = `${paper.perfect ? 'Legendary!' : 'Street bonus'} +${eventReward}  \u00b7  ${reward} pts`;
    } else if (paper.special) {
      verdict = landings[paper.kind];
      detail = `Request +${extra}  \u00b7  ${reward} pts`;
    } else if (paper.launch) {
      detail = `${landings[paper.kind]}  \u00b7  Skill +${extra}  \u00b7  ${reward} pts`;
    }
  } else {
    streak = 0;
  }
  sound.landing(paper, chain, stopIndex === total - 1);
  response = {
    index: stopIndex, number: route.stops[stopIndex].number, at: time,
    kind: paper?.kind ?? 'skipped', still: reducedMotion.matches
  };
  const voiceDuration = dialogue.respond(paper, stopIndex, muted);
  response.recorded = voiceDuration > 0;
  if (paper) landed.push({ ...paper, arrival: time });
  results.push({hit: Boolean(hit), special: Boolean(paper?.special), event: Boolean(paper?.streetBonus)});
  shot = null;
  stopIndex++;
  updateScore();
  get('feedback').hidden = false;
  get('verdict').textContent = verdict;
  get('detail').textContent = detail;
  get('feedback').className = chain ? 'perfect' : hit ? 'hit' : 'miss';
  get('feedback').classList.toggle('special', Boolean(paper?.special || paper?.streetBonus));
  messageUntil = time + reactionHold;
  if (stopIndex === total) finishAt = time + Math.max(2.05, voiceDuration + .2);
  const t = activeTrip();
  speed = t.speed[0] + stopIndex * t.speed[1];
}

function step(delta) {
  const focusShot = shot || landed.at(-1);
  if (mode === 'playing' && !reducedMotion.matches) delta *= 1 - .69 * streetEvents.focus(focusShot, time);
  time += delta;
  if (mode !== 'playing') return;
  const reactionAge = response ? time - response.at : Infinity;
  const focus = Math.max(0, Math.min(1, (1.12 - reactionAge) / .65));
  const untilNext = (route.stops[stopIndex]?.distance ?? travel) - travel;
  const event = events.get(stopIndex);
  if (event && !event.announced && untilNext <= 16 && !shot && !watchingLanding()) {
    event.announced = true;
    sound.eventCue(event.id);
  }
  const cruise = Math.max(0, Math.min(1, (untilNext - 14) / 8));
  const rush = chain >= 3 ? 1 : 0;
  const acceleration = Math.min(1, reactionAge / 1.22);
  const throttle = speed + rush * .42 + cruise * acceleration * (2.8 + rush * 1.75) + streetEvents.boost(event, untilNext);
  velocity = throttle * (1 - .74 * focus);
  const aiming = gesture?.active && performance.now() - gesture.start < aimAssistMs;
  travel += velocity * delta * (aiming ? .38 : 1);
  if (cueIndex < route.districts.length && route.districts[cueIndex].corner - travel < 10) {
    sound.streetCue(cueIndex++);
  }
  landed = landed.filter(paper => paper.position - travel > .5);
  if (time >= messageUntil) get('feedback').hidden = true;
  if (response && (reactionAge >= 1.84 || (!watchingLanding() && untilNext <= 16 && !finishAt))) dialogue.hide();
  if (finishAt) {
    if (time >= finishAt) showPanel('over');
  } else if (shot) {
    if (time - shot.release >= shot.duration) settle(shot);
  } else if (route.stops[stopIndex].distance - travel < 5.9) settle(null);
}

function marker(goal, menu, aiming) {
  const { left, top, radius } = goal;
  const far = goal.ahead > 13.8;
  const throwGreen = activeTrip().green;
  const late = goal.ahead < ideal - throwGreen;
  const color = far ? '#ffffff' : goal.green ? '#44ffab' : late ? '#ff8751' : '#ffbd22';
  effects.save();
  if (aiming) effects.globalAlpha = .28;
  effects.translate(left, top);
  effects.shadowColor = '#0b1619ae';
  effects.shadowBlur = 6;
  art.oval(effects, far ? '#192d4252' : goal.green ? '#00a57559' : '#ffa30042', 0, 0, radius);
  effects.lineWidth = Math.max(3, radius * .095);
  effects.strokeStyle = color;
  effects.stroke();
  effects.shadowBlur = 0;
  art.oval(effects, color, 0, 0, radius * .14);
  effects.lineWidth = 1.75;
  effects.strokeStyle = '#fff';
  effects.stroke();
  const closing = Math.max(0, Math.min(1, (goal.ahead - ideal - throwGreen) / (13.8 - ideal - throwGreen)));
  const countdown = Math.max(0, Math.min(1, (goal.ahead - ideal + throwGreen) / (throwGreen * 2)));
  effects.lineWidth = goal.green ? 3.5 : 2;
  effects.globalAlpha = aiming ? .32 : goal.green ? 1 : .76;
  effects.beginPath();
  const outside = radius + 7 + closing * radius * .72;
  effects.arc(0, 0, outside, -Math.PI / 2, Math.PI * (2 * countdown - .5));
  effects.stroke();
  if (goal.green) {
    effects.fillStyle = color;
    for (let tick = 0; tick < 4; tick++) {
      effects.rotate(Math.PI / 2);
      effects.fillRect(radius + 11, -2, 9, 4);
    }
  }
  effects.restore();
  if (!menu && !aiming) {
    get('guide').classList.toggle('now', goal.green);
    const instruction = far ? 'Get ready' : goal.green ? 'Throw now!' : late ? 'Last chance!' : 'Aim for green';
    const hint = goal.request ? 'Swipe up or hold X' : goal.event?.wind ? 'Swipe or hold X' : `${stopIndex + 1}/${total}  \u00b7  ${goal.balcony ? 'Balcony' : 'Gate'}  \u00b7  ${instruction}`;
    if (get('guide').textContent !== hint) get('guide').textContent = hint;
  }
}

function aimGuide(goal) {
  const plan = gesture?.active && !gesture.cancel ? predict(goal) : null;
  if (gesture) gesture.preview = plan;
  const request = goal.request;
  const event = goal.event;
  const locked = plan?.special || streetEvents.reward(event, plan) > 0;
  const color = locked ? '#ffe062' : plan?.hit ? '#74ffcc' : '#ff8a63';
  if (request || event) {
    const direction = event?.wind ? (event.wind > 0 ? ' \u2192' : ' \u2190') : '';
    const task = event ? `${event.name}${direction} · ${event.tip}` : `${goal.resident} · ${request.title}`;
    if (get('task').textContent !== task) get('task').textContent = task;
    const topPrize = event?.id === 'dog' || (plan ? plan.perfect : goal.green);
    const bounty = `+${event ? streetEvents.prize(topPrize) : throwing.bonus}`;
    if (get('bounty').textContent !== bounty) get('bounty').textContent = bounty;
    get('request').classList.toggle('event', Boolean(event));
    get('request').classList.toggle('locked', Boolean(locked));
  }
  if (!gesture?.active) return;
  const hint = !plan ? 'Release to cancel' : locked ? 'Locked! Release now' : plan.hit ? `Release · ${landings[plan.kind]}` : plan.error;
  get('guide').classList.toggle('now', Boolean(plan?.hit));
  if (get('guide').textContent !== hint) get('guide').textContent = hint;
  if (!plan) return;

  effects.save();
  effects.shadowColor = '#0c263e';
  effects.shadowBlur = 4;
  if (request) {
    const destination = street.project(request.across, request.high, goal.ahead + request.offset);
    const size = Math.max(15, goal.radius * .62);
    effects.save();
    effects.translate(destination.left, destination.top);
    effects.rotate(Math.PI / 4);
    effects.fillStyle = locked ? '#ffcf4699' : '#7b530f88';
    effects.strokeStyle = '#ffdc59';
    effects.lineWidth = 3;
    effects.fillRect(-size/2, -size/2, size, size);
    effects.strokeRect(-size/2, -size/2, size, size);
    effects.restore();
  }
  for (let index = 1; index <= 18; index++) {
    const phase = index / 18;
    const point = projectFlight(plan, phase);
    art.oval(effects, index === 18 ? color : '#fffdf3', point.left, point.top, index === 18 ? 7 : 3.6 - phase * 1.5);
    if (index === 18) {
      effects.strokeStyle = '#ffffff';
      effects.lineWidth = 2;
      effects.stroke();
    }
  }
  if (!gesture.keyboard) {
    effects.strokeStyle = color;
    effects.lineWidth = 3;
    effects.beginPath();
    effects.moveTo(gesture.left, gesture.top);
    effects.lineTo(gesture.x, gesture.y);
    effects.stroke();
    art.oval(effects, '#142934b0', gesture.left, gesture.top, 10);
    effects.stroke();
    art.oval(effects, color, gesture.x, gesture.y, 6);
  }
  effects.restore();
}

function projectFlight(paper, fraction) {
  const point = throwing.trajectory(paper, fraction);
  const projected = street.project(point.across, point.high, point.position - travel);
  const grip = (1 - fraction) ** 5;
  return {
    left: projected.left + (width * (width < height ? .43 : .305) - projected.left) * grip,
    top: projected.top + (height * .78 - projected.top) * grip
  };
}

function flight(paper) {
  const progress = Math.min(1, (time - paper.release - throwing.windup) / (paper.duration - throwing.windup));
  if (progress < 0) return;
  const end = street.project(paper.across, paper.high, paper.position - travel);
  const start = { left: width * (width < height ? .43 : .305), top: height * .78 };
  const skim = paper.kind === 'slide' || paper.kind === 'skip';
  const arc = Math.min(height * (skim ? .11 : paper.balcony ? .15 : .24), width * .3);
  const point = fraction => paper.launch ? projectFlight(paper, fraction) : ({
    left: start.left + (end.left - start.left) * fraction + Math.sin(fraction * Math.PI) * width * (.092 - (paper.event?.wind || 0) * .12),
    top: start.top + (end.top - start.top) * fraction - arc * 4 * fraction * (1 - fraction)
  });
  for (let index = 1; index <= 7; index++) {
    const trail = point(Math.max(0, progress - .023 * index));
    art.oval(effects, '#fffcea9c', trail.left, trail.top, 4 - index * .48);
  }
  const position = point(progress);
  const size = Math.min(width * .26, height * .3) * (1 - progress) ** 2 + Math.max(26, end.scale * .54);
  const rotation = (2 * Math.PI * (paper.spin ?? 1) + paper.rotation) * progress;
  const tilt = 1 + (paper.tilt - 1) * progress ** 3;
  const pivot = paper.kind === 'hook' ? paper.direction * .19 * progress ** 3 : 0;
  art.folded(effects, position.left, position.top, size, rotation, tilt, pivot);
}

function navigation(rider, next) {
  radar(rider, travel, results);
  const district = route.districts[rider.index];
  if (get('district').textContent !== district.name) get('district').textContent = district.name;
  if (!next || next.distance - travel <= 16) return;
  get('guide').classList.remove('now');
  const remaining = district.corner - travel;
  const turn = district.turn > 0 ? '\u21b1 Right' : '\u21b0 Left';
  const text = rider.lean ? `Entering ${route.districts[Math.floor(stopIndex / 3)].name}`
    : district.turn && remaining < 16 ? `${turn} in ${Math.ceil(remaining)} m` : `Next delivery in ${Math.ceil(next.distance - travel)} m`;
  if (get('guide').textContent !== text) get('guide').textContent = text;
}

function impact(paper) {
  const age = time - paper.arrival;
  if (!paper.hit || age > .48) return;
  const center = street.project(paper.across, paper.high, paper.position - travel);
  const size = Math.max(24, Math.min(center.scale * .46, height * .07));
  const phase = age / .48;
  effects.save();
  effects.translate(center.left, center.top);
  effects.globalAlpha = (1 - phase) ** 2;
  effects.lineWidth = 3;
  effects.strokeStyle = paper.perfect ? '#fff6b0' : '#fff';
  effects.beginPath();
  effects.arc(0, 0, size * (.48 + 1.65 * Math.sqrt(phase)), 0, Math.PI * 2);
  effects.stroke();
  if (paper.perfect) {
    effects.globalAlpha = 1 - phase;
    effects.translate(0, size * phase ** 2 * .76);
    for (let ray = 0; ray < 16; ray++) {
      effects.rotate(Math.PI / 8);
      const distance = size * (.52 + (ray % 3 + 2) * (1 - (1 - phase) ** 3) * .57);
      effects.fillStyle = ['#ffce1e', '#fffdef', '#ff902a', '#85ffcc'][ray % 4];
      effects.fillRect(distance, -2, size * (.3 - phase * .22), 4);
    }
  }
  effects.restore();
}

function slipstream(strength) {
  if (strength <= 0) return;
  effects.save();
  effects.translate(width * .55, height * .49);
  effects.lineWidth = 2;
  effects.beginPath();
  for (let index = 0; index < 31; index++) {
    const angle = index * 2.4;
    const phase = (time * 2.3 + index * .53) % 1;
    const left = Math.cos(angle) * width;
    const top = Math.sin(angle) * height;
    const start = .47 + phase * .32;
    effects.moveTo(left * start, top * start);
    effects.lineTo(left * (start + .086), top * (start + .086));
  }
  effects.globalAlpha = .27 * strength;
  effects.strokeStyle = chain >= 3 ? '#ffe98f' : '#fff';
  effects.stroke();
  effects.restore();
}

function draw() {
  const menu = mode === 'menu' || mode === 'help';
  const recent = shot || landed.at(-1);
  const rider = route.pose(travel);
  const next = route.stops[stopIndex];
  const event = menu ? null : events.get(watchingLanding() ? response.index : stopIndex);
  const focus = menu || reducedMotion.matches ? 0 : streetEvents.focus(recent, time);
  if (focus > 0 || !get('film').hidden) {
    get('game').style.setProperty('--focus', focus);
    get('game').classList.toggle('trick', focus > 0);
    get('film').hidden = focus === 0;
  }
  const boost = menu || reducedMotion.matches ? 0 : Math.min(1, Math.max(0, (velocity - 5) / 4));
  if (!menu || !menuPainted) street.draw(travel, time, !menu, recent, landed, rider, next, boost, response, event, focus);
  if (response && !get('quip').hidden) {
    const point = watchingLanding() ? street.speaker?.(response.index) : null;
    dialogue.position(point, width, height);
  }
  if (mode === 'playing') sound.ride(velocity, chain);
  if (!menu) navigation(rider, next);
  menuPainted = menu;
  const motion = menu || reducedMotion.matches ? 0 : Math.sin(time * 22) * 1.4 + Math.sin(travel * 1.7) * (2 + boost);
  const bikeRig = get('bike-rig') || get('bike')?.parentElement;
  if (bikeRig) bikeRig.style.transform = `translateY(${motion + boost * 11}px) rotate(${rider.lean * 4}deg)`;
  effects.clearRect(0, 0, width, height);
  if (activeTrip().id === 'night' && mode === 'playing' && !menu && !reducedMotion.matches) {
    if (street.physicalPaper) diwali.paintNightStreetDecor(effects, width, height, travel, time, street.project);
  }
  slipstream(boost * (1 - focus));
  if (event?.wind && !reducedMotion.matches) {
    const {strength} = streetEvents.motion(event, travel);
    if (strength > 0) streetEvents.windStreaks(effects, width, height, time, event.wind, strength);
  }
  if (!reducedMotion.matches && recent?.arrival != null) impact(recent);
  const age = recent ? time - recent.release : 2;
  const lift = age < .11 ? age / .11 : Math.max(0, 1 - (age - .11) * 6);
  const lower = age < .11 ? 0 : Math.min(1, (age - .11) * 8, Math.max(0, (1.19 - age) * 5));
  get('hand').classList.toggle('empty', age >= .085 && age < .46);
  get('hand').style.transform = `translate(${lift * 10}%,${lower * 115 - lift * 21}%) rotate(${Math.sin(time * 2) * 1.4 + lift * 17}deg)`;
  const aiming = Boolean(gesture?.active);
  get('game').classList.toggle('aiming', aiming);
  const targeting = !shot && next && next.distance - travel <= 16 && !watchingLanding();
  get('request').hidden = menu || !targeting || !(next.request || event);
  if (!menu) get('guide').hidden = Boolean(shot || finishAt || watchingLanding());
  if (shot && !street.physicalPaper) flight(shot);
  if (targeting) {
    const goal = target();
    marker(goal, menu, aiming);
    if (!menu) aimGuide(goal);
  }
  get('guide').classList.toggle('wide', Boolean(gesture?.preview && !gesture.preview.hit));
}

get('audio').onclick = () => {
  muted = !muted;
  saveSettings();
  updateSound();
  get('audio').blur();
  sound.play(mode === 'playing' && !muted);
};
get('info').onclick = () => {
  void sound.unlock();
  showPanel('help');
};
get('start').onclick = () => {
  void sound.unlock();
  startRoute(trips.defaultId);
};
get('stop').onclick = () => {
  if (mode === 'playing') showPanel('paused');
};
get('navigation').onclick = get('stop').onclick;
get('primary').onclick = () => mode === 'paused' ? resume() : startRoute(tripId);
get('share-x').onclick = () => {
  window.open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(shareMessage()), '_blank', 'noopener,noreferrer');
  get('share-x').blur();
};
get('home').onclick = showMenu;
dialog.oncancel = event => {
  event.preventDefault();
  if (mode === 'paused') resume();
  else showMenu();
};
function skipTrick() {
  const paper = shot || landed.at(-1);
  if (mode !== 'playing' || !paper?.cinematic || time > paper.release + paper.duration + .35) return false;
  paper.cinematic = false;
  return true;
}
scene.onpointerdown = event => {
  if (event.button !== 0 || !event.isPrimary) return;
  if (mode === 'menu') return startRoute(tripId);
  if (skipTrick()) return;
  if (gesture || !canThrow()) return;
  gesture = {
    pointer: event.pointerId, index: stopIndex, start: event.timeStamp, moved: event.timeStamp,
    left: event.clientX, top: event.clientY, x: event.clientX, y: event.clientY,
    threshold: event.pointerType === 'mouse' ? 7 : 12,
    unit: Math.max(82, Math.min(178, Math.min(width,height) * .235)), goal: target()
  };
  if (event.isTrusted) scene.setPointerCapture(event.pointerId);
};
scene.onpointermove = updateGesture;
scene.onpointerup = event => {
  if (gesture?.pointer !== event.pointerId) return;
  updateGesture(event);
  releaseGesture();
};
scene.onlostpointercapture = scene.onpointercancel = event => {
  if (gesture?.pointer === event.pointerId) cancelGesture();
};
window.onkeydown = event => {
  if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
  if (event.code === 'Escape' && gesture) {
    event.preventDefault();
    cancelGesture();
    return;
  }
  if (['Escape', 'KeyP', 'KeyM'].includes(event.code)) {
    if (mode === 'playing') {
      event.preventDefault();
      showPanel('paused');
    } else if (mode === 'paused' && event.code !== 'Escape') resume();
    return;
  }
  if (event.code === 'KeyX' && !gesture && canThrow()) {
    event.preventDefault();
    gesture = {keyboard: true, active: true, index: stopIndex, start: performance.now()};
    return;
  }
  if (!['Space', 'ArrowUp', 'ArrowDown'].includes(event.code)) return;
  if (event.code === 'Space' && document.activeElement.tagName === 'BUTTON') return;
  event.preventDefault();
  if (event.code === 'Space' && skipTrick()) return;
  if (mode === 'menu') startRoute(tripId);
  else throwPaper(null, event.code === 'ArrowUp' ? -.5 : event.code === 'ArrowDown' ? .5 : 0);
};
window.onkeyup = event => {
  if (event.code === 'KeyX' && gesture?.keyboard) releaseGesture();
};
window.onblur = () => {
  if (mode === 'playing') showPanel('paused');
};
window.onresize = resize;
let lastFrame;
function frame(now) {
  const milliseconds = now - (lastFrame ?? now);
  if (mode === 'playing') street.adapt?.(milliseconds);
  let remaining = Math.min(.1, milliseconds / 1000);
  lastFrame = now;
  if (mode !== 'paused' && mode !== 'over') {
    while (remaining > 0) {
      const delta = Math.min(remaining, 1 / 120);
      step(delta);
      remaining -= delta;
    }
    draw();
  }
  requestAnimationFrame(frame);
}

updateSound();
showMenu();
resize();
applyTripTheme();
street.ready?.catch(error => console.warn('Shanti Nagar asset unavailable:', error.message)).then(() => {
  menuPainted = false;
  draw();
});
requestAnimationFrame(frame);
