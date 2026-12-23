(function () {
  "use strict";

  const $ = function (id) { return document.getElementById(id); };
  const { Game, LEVELS } = GoldEngine;
  const game = new Game();
  const art = GoldArt.createRenderer($("gameCanvas"));
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const itemNames = { gold: "金块", gem: "宝石", rock: "石头", bag: "钱袋" };

  function readSetting(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value === null ? fallback : JSON.parse(value);
    } catch (_) { return fallback; }
  }
  function writeSetting(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* Storage may be unavailable. */ }
  }
  let soundOn = readSetting("golden-miner-sound", true) !== false;
  const savedBest = readSetting("golden-miner-best", 0);
  let best = Number.isFinite(savedBest) && savedBest > 0 ? Math.floor(savedBest) : 0;
  let audio = null;

  // Short, synthesized arcade sounds keep the game self-contained.
  const sounds = {
    start: [[392,523,.09,"triangle",.04,0],[523,659,.09,"triangle",.04,.08],[659,784,.15,"triangle",.035,.16]],
    fire: [[420,180,.10,"square",.025,0]],
    catch: [[520,740,.07,"triangle",.045,0]],
    collect: [[659,659,.07,"square",.025,0],[880,880,.13,"triangle",.04,.07]],
    miss: [[210,150,.08,"triangle",.025,0]],
    pause: [[370,294,.09,"triangle",.035,0]],
    resume: [[294,370,.09,"triangle",.035,0]],
    levelClear: [[523,523,.1,"triangle",.04,.23],[659,659,.1,"triangle",.04,.33],[784,784,.2,"triangle",.04,.43]],
    won: [[523,523,.1,"triangle",.045,.23],[659,659,.1,"triangle",.045,.33],[784,784,.12,"triangle",.045,.43],[1047,1047,.3,"triangle",.04,.55]],
    lost: [[392,330,.15,"triangle",.04,0],[330,262,.22,"triangle",.04,.15]],
    toggle: [[660,740,.08,"triangle",.035,0]]
  };
  function unlockAudio() {
    if (!soundOn) return;
    try {
      const AudioClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioClass) return;
      if (!audio) audio = new AudioClass();
      if (audio.state === "suspended") audio.resume().catch(function () {});
    } catch (_) { audio = null; }
  }
  function playSound(name) {
    if (!soundOn || !audio || !sounds[name]) return;
    try {
      const start = audio.currentTime;
      for (const [from,to,duration,wave,volume,delay] of sounds[name]) {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        const at = start + delay;
        oscillator.type = wave;
        oscillator.frequency.setValueAtTime(from,at);
        oscillator.frequency.exponentialRampToValueAtTime(to,at+duration);
        gain.gain.setValueAtTime(.0001,at);
        gain.gain.exponentialRampToValueAtTime(volume,at+.012);
        gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
        oscillator.connect(gain); gain.connect(audio.destination);
        oscillator.start(at); oscillator.stop(at+duration+.02);
        oscillator.onended = function () { oscillator.disconnect(); gain.disconnect(); };
      }
    } catch (_) { /* Audio is optional. */ }
  }

  function text(id, value) {
    const el = $(id), next = String(value);
    if (el.textContent !== next) el.textContent = next;
  }
  function attr(id, name, value) {
    const el = $(id), next = String(value);
    if (el.getAttribute(name) !== next) el.setAttribute(name,next);
  }
  function announce(message) { text("announcer",message); }

  function consumeEvents() {
    for (const event of game.drainEvents()) {
      playSound(event.type);
      if (event.type === "catch") {
        art.burst(event.x,event.y,event.itemType);
        announce("抓到" + itemNames[event.itemType] + "，正在回收。");
      } else if (event.type === "collect") {
        art.score(event.value);
        if (game.total > best) {
          best = game.total;
          writeSetting("golden-miner-best",best);
        }
        announce("获得 " + event.value + " 金币。");
      } else if (event.type === "levelClear") announce("本关过关，准备进入下一关。");
      else if (event.type === "won") announce("全部关卡完成。");
      else if (event.type === "lost") announce("时间到，挑战结束。");
    }
  }

  let lastMode = "", lastUISignature = "";
  function syncUI() {
    const mode = game.mode;
    const signature = [mode,game.level,game.earned,Math.ceil(game.remaining),game.hook.motion,game.hook.cargo && game.hook.cargo.type,best,soundOn].join("|");
    if (signature === lastUISignature) return;
    lastUISignature=signature;
    const goal = LEVELS[game.level].goal;
    text("levelValue",String(game.level+1).padStart(2,"0"));
    text("scoreValue",game.earned);
    text("goalValue",goal);
    text("timeValue",Math.ceil(game.remaining));
    text("bestValue",best);
    attr("goalProgress","aria-valuemax",goal);
    attr("goalProgress","aria-valuenow",Math.min(game.earned,goal));
    const progress = Math.min(100,game.earned/goal*100) + "%";
    if ($("progressFill").style.width !== progress) $("progressFill").style.width = progress;
    $("timeCell").classList.toggle("warning",game.remaining <= 10);
    $("scene").classList.toggle("playing",mode === "playing" || mode === "ready");
    $("soundButton").setAttribute("aria-pressed",String(soundOn));
    attr("soundIcon","href",soundOn ? "#i-sound" : "#i-muted");
    text("soundLabel",soundOn ? "音效开" : "音效关");

    const motion = game.hook.motion;
    let title, hint, action, icon = "#i-hook", disabled = false;
    if (mode === "ready") {
      title="矿钩待命"; hint="观察抓钩摆动，找准时机挖宝。"; action="开始挖矿"; icon="#i-play";
    } else if (mode === "playing") {
      if (motion === "swing") {
        title="抓钩摆动中"; hint="点击矿场或按空格键放钩。"; action="放下抓钩";
      } else if (motion === "out") {
        title="抓钩伸出中"; hint="抓钩正沿当前方向前进。"; action="抓钩伸出中"; disabled=true;
      } else {
        title=game.hook.cargo ? "抓到"+itemNames[game.hook.cargo.type] : "抓钩回收中";
        hint=game.hook.cargo ? "宝物正在运回矿场。" : "这次没有抓到物品。";
        action="抓钩回收中"; disabled=true;
      }
    } else if (mode === "paused") {
      title="游戏已暂停"; hint="准备好后继续挖矿。"; action="继续挖矿"; icon="#i-play";
    } else if (mode === "levelClear") {
      title="本关完成"; hint="金币目标已达成。"; action="下一关"; icon="#i-play";
    } else if (mode === "won") {
      title="全部通关"; hint="三片矿区都已完成挑战。"; action="再玩一次"; icon="#i-restart";
    } else {
      title="时间到"; hint="再试一次，争取达到金币目标。"; action="再玩一次"; icon="#i-restart";
    }
    text("statusTitle",title); text("statusText",hint); text("actionLabel",action);
    attr("actionIcon","href",icon);
    $("actionButton").disabled=disabled;
    $("actionKey").hidden=!(mode === "ready" || (mode === "playing" && motion === "swing"));
    $("statusLight").classList.toggle("active",mode === "playing");
    $("statusLight").classList.toggle("warning",mode === "lost");
    $("pauseButton").disabled=!(mode === "playing" || mode === "paused");
    $("pauseButton").setAttribute("aria-label",mode === "paused" ? "继续游戏" : "暂停游戏");
    $("pauseButton").title=mode === "paused" ? "继续游戏（P）" : "暂停游戏（P）";
    attr("pauseIcon","href",mode === "paused" ? "#i-play" : "#i-pause");
    $("restartButton").disabled=mode === "ready";

    if (mode !== lastMode) {
      const overlays = {
        paused: ["游戏暂停","稍作休息","计时已停止，准备好后继续挖矿。","继续挖矿"],
        levelClear: ["关卡完成","矿区已达标","本关获得 " + game.earned + " 金币。下一关的目标是 " + LEVELS[Math.min(game.level+1,2)].goal + " 金币。","前往下一关"],
        won: ["挑战成功","黄金矿工大师","三关全部完成！本次共获得 " + game.total + " 金币。","再玩一次"],
        lost: ["挑战结束","时间到","本关获得 " + game.earned + " / " + goal + " 金币。调整时机，再挑战一次。","再玩一次"]
      };
      const details=overlays[mode];
      const overlay=$("sceneOverlay");
      const overlayHadFocus=document.activeElement === $("overlayAction");
      overlay.hidden=!details;
      if (details) {
        text("overlayKicker",details[0]); text("overlayTitle",details[1]);
        text("overlayText",details[2]); text("overlayAction",details[3]);
        if (!document.querySelector("dialog[open]")) $("overlayAction").focus({preventScroll:true});
      } else if (overlayHadFocus) $("actionButton").focus({preventScroll:true});
      lastMode=mode;
    }
  }

  function refresh() { consumeEvents(); syncUI(); }
  function newRun() {
    game.reset(); art.clear(); game.start(); refresh();
  }
  function primaryAction() {
    unlockAudio();
    if (game.mode === "ready") game.start();
    else if (game.mode === "playing") game.fire();
    else if (game.mode === "paused") game.resume();
    else if (game.mode === "levelClear") { art.clear(); game.nextLevel(); }
    else if (game.mode === "lost" || game.mode === "won") { newRun(); return; }
    refresh();
  }
  function togglePause() {
    unlockAudio();
    if (game.mode === "playing") game.pause();
    else if (game.mode === "paused") game.resume();
    refresh();
  }

  let dialogState = null;
  function openDialog(id) {
    if (dialogState) return;
    unlockAudio();
    const resume = game.mode === "playing";
    if (resume) game.pause();
    const dialog=$(id);
    dialogState={dialog,resume};
    dialog.showModal();
    refresh();
  }
  function requestRestart() {
    if (game.mode === "ready") return;
    if (game.mode === "lost" || game.mode === "won") { unlockAudio(); newRun(); }
    else openDialog("restartDialog");
  }

  $("soundButton").addEventListener("click",function () {
    soundOn=!soundOn; writeSetting("golden-miner-sound",soundOn);
    if (soundOn) { unlockAudio(); playSound("toggle"); }
    syncUI();
  });
  $("helpButton").addEventListener("click",function () { openDialog("helpDialog"); });
  $("actionButton").addEventListener("click",primaryAction);
  $("overlayAction").addEventListener("click",primaryAction);
  $("pauseButton").addEventListener("click",togglePause);
  $("restartButton").addEventListener("click",requestRestart);
  $("gameCanvas").addEventListener("click",function () {
    if (game.mode === "ready") { unlockAudio(); game.start(); game.fire(); refresh(); }
    else if (game.mode === "playing") primaryAction();
  });
  document.querySelectorAll("[data-close]").forEach(function (button) {
    button.addEventListener("click",function () { $(button.dataset.close).close(); });
  });
  ["helpDialog","restartDialog"].forEach(function (id) {
    $(id).addEventListener("close",function () {
      if (dialogState && dialogState.dialog === $(id)) {
        const resume=dialogState.resume;
        dialogState=null;
        if (resume && game.mode === "paused") game.resume();
        refresh();
      }
    });
  });
  $("confirmRestart").addEventListener("click",function () {
    if (dialogState) dialogState.resume=false;
    $("restartDialog").close();
    newRun();
  });

  document.addEventListener("keydown",function (event) {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || dialogState) return;
    const target=event.target;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
    if (event.code === "Space") {
      // Keep normal keyboard activation for utility and overlay buttons.
      if (target && target.tagName === "BUTTON" && target.id !== "actionButton") return;
      event.preventDefault(); primaryAction();
    } else if (event.key.toLowerCase() === "p" && (game.mode === "playing" || game.mode === "paused")) {
      event.preventDefault(); togglePause();
    } else if (event.key.toLowerCase() === "r" && game.mode !== "ready") {
      event.preventDefault(); requestRestart();
    }
  });
  document.addEventListener("visibilitychange",function () {
    if (document.hidden && game.mode === "playing") { game.pause(); refresh(); }
    previousTime=null;
  });

  let previousTime=null, elapsed=0;
  function frame(now) {
    const dt=previousTime === null ? 0 : Math.min(.05,Math.max(0,(now-previousTime)/1000));
    previousTime=now;
    elapsed+=dt;
    game.update(dt);
    consumeEvents();
    syncUI();
    art.draw(game,elapsed,dt,reducedMotion);
    requestAnimationFrame(frame);
  }
  refresh();
  requestAnimationFrame(frame);
})();
