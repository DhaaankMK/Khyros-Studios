(function () {
  "use strict";

  // Sons (respeitam o botão "Som" e a preferência salva)
  var sounds = {
    click: new Audio("assets/audio/click.mp3"),
    ok: new Audio("assets/audio/sucesso.mp3"),
    erro: new Audio("assets/audio/erro.mp3"),
    aviso: new Audio("assets/audio/notificacao.wav")
  };
  var soundOn = true;
  try { soundOn = localStorage.getItem("khyros-som") !== "off"; } catch (e) {}

  var soundBtn = document.getElementById("sound");
  function paintSound() {
    soundBtn.textContent = soundOn ? "Som ligado" : "Som desligado";
    soundBtn.setAttribute("aria-pressed", String(soundOn));
  }
  function play(name) {
    if (!soundOn || !sounds[name]) return;
    try { sounds[name].currentTime = 0; var p = sounds[name].play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }
  paintSound();
  soundBtn.addEventListener("click", function () {
    soundOn = !soundOn;
    try { localStorage.setItem("khyros-som", soundOn ? "on" : "off"); } catch (e) {}
    paintSound();
    play("click");
  });

  // Som de clique (delegado, vale também para botões criados depois)
  document.addEventListener("click", function (e) {
    var el = e.target.closest(".btn:not([data-go]):not(.is-off), .social a, .chip");
    if (el && el.id !== "copy") play("click");
  });


  // ===== Jogos: lidos do arquivo jogos.json (na raiz do repositório) =====
  var all = [];
  var gamesEl = document.getElementById("games");
  var emptyEl = document.getElementById("games-empty");
  var dlg = document.getElementById("profile");
  var lastFocus = null;
  var currentFilter = "todos";

  function slug(t) {
    return String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  function str(v) { return typeof v === "string" ? v.trim() : ""; }
  function normPlat(v) {
    v = slug(str(v));
    if (v === "roblox") return "roblox";
    if (v === "computador" || v === "pc" || v === "python") return "computador";
    return "";
  }
  // Aceita só links https://
  function safeUrl(u) { u = str(u); return /^https:\/\/\S+$/i.test(u) ? u : ""; }
  // Nome de arquivo da raiz do repositório (sem pastas, sem ..)
  function fileUrl(name) {
    name = str(name);
    if (!name || !/^[\w][\w .()+-]*$/.test(name) || name.indexOf("..") >= 0) return "";
    return encodeURIComponent(name);
  }
  function safeCover(c) {
    c = str(c);
    return /^assets\/img\/[\w\/.-]+$/.test(c) && c.indexOf("..") < 0 ? c : "";
  }
  function normalize(raw, i) {
    if (!raw || typeof raw !== "object" || raw.rascunho === true || raw.ativo === false) return null;
    var nome = str(raw.nome);
    var plat = normPlat(raw.plataforma);
    if (!nome) { console.warn("jogos.json: jogo #" + (i + 1) + " sem \"nome\" (ignorado)"); return null; }
    if (!plat) { console.warn("jogos.json: \"" + nome + "\" precisa de plataforma \"roblox\" ou \"computador\" (ignorado)"); return null; }
    var desc = str(raw.descricao);
    var resumo = str(raw.resumo) || (desc.length > 110 ? desc.slice(0, 107).replace(/\s+\S*$/, "") + "..." : desc);
    return {
      id: slug(raw.id || nome), nome: nome, plataforma: plat, resumo: resumo, descricao: desc,
      tags: Array.isArray(raw.tags) ? raw.tags.map(str).filter(Boolean) : [],
      capa: safeCover(raw.capa), status: str(raw.status), versao: str(raw.versao), licenca: str(raw.licenca),
      emBreve: raw.embreve === true,
      lancamento: str(raw.lancamento), aviso: str(raw.aviso),
      roblox: safeUrl(raw.roblox), github: safeUrl(raw.github), itch: safeUrl(raw.itch), arquivo: fileUrl(raw.arquivo)
    };
  }

  function findGame(id) { for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i]; return null; }
  function platLabel(p) { return p === "roblox" ? "Roblox" : "Computador"; }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function coverEl(g, cls) {
    var box = el("div", cls + " cover-" + g.plataforma);
    if (g.capa) {
      var img = document.createElement("img");
      img.src = g.capa; img.alt = ""; img.loading = "lazy";
      img.addEventListener("error", function () { img.remove(); box.appendChild(el("span", "cover-txt", g.nome)); });
      box.appendChild(img);
    } else {
      box.appendChild(el("span", "cover-txt", g.nome));
    }
    return box;
  }

  function renderGames() {
    gamesEl.textContent = "";
    var n = 0;
    all.forEach(function (g) {
      if (currentFilter !== "todos" && g.plataforma !== currentFilter) return;
      n++;
      var li = el("li");
      var b = el("button", "game px");
      b.type = "button";
      b.appendChild(coverEl(g, "game-cover"));
      var body = el("div", "game-body");
      var badges = el("div", "badges");
      badges.appendChild(el("span", "badge badge-" + g.plataforma, platLabel(g.plataforma)));
      if (g.emBreve) badges.appendChild(el("span", "badge badge-soon", "Em breve!"));
      body.appendChild(badges);
      body.appendChild(el("h3", null, g.nome));
      body.appendChild(el("p", null, g.resumo));
      b.appendChild(body);
      b.addEventListener("click", function () { go("jogo-" + g.id); });
      li.appendChild(b);
      gamesEl.appendChild(li);
    });
    emptyEl.hidden = n !== 0;
  }
  document.querySelectorAll("[data-filter]").forEach(function (c) {
    c.addEventListener("click", function () {
      currentFilter = c.getAttribute("data-filter");
      document.querySelectorAll("[data-filter]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === c)); });
      renderGames();
    });
  });

  // Botão bloqueado quando o jogo está "Em breve!" (embreve: true) ou quando o link ainda está vazio
  function linkBtn(label, url, cls, isDownload, locked) {
    if (!url || locked) {
      var off = el("span", "btn btn-ghost is-off", label + " · Em breve!");
      off.setAttribute("aria-disabled", "true");
      return off;
    }
    var a = el("a", "btn " + cls, label);
    a.href = url;
    if (isDownload) a.setAttribute("download", "");
    else { a.target = "_blank"; a.rel = "noopener noreferrer"; }
    return a;
  }

  function openProfile(g) {
    if (!dlg.open) lastFocus = document.activeElement;
    document.getElementById("pf-title").textContent = g.nome;
    document.getElementById("pf-desc").textContent = g.descricao || g.resumo;
    var plat = document.getElementById("pf-platform");
    plat.textContent = "Plataforma: " + platLabel(g.plataforma);
    plat.className = "badge badge-" + g.plataforma;
    var soon = document.getElementById("pf-soon");
    soon.hidden = !g.emBreve;
    var aviso = document.getElementById("pf-aviso");
    aviso.textContent = g.aviso;
    aviso.hidden = !g.aviso;

    var cover = document.getElementById("pf-cover");
    cover.textContent = "";
    cover.appendChild(coverEl(g, "pf-cover-in"));

    var tags = document.getElementById("pf-tags");
    tags.textContent = "";
    g.tags.forEach(function (t) { tags.appendChild(el("li", null, t)); });

    var facts = document.getElementById("pf-facts");
    facts.textContent = "";
    [["Plataforma", platLabel(g.plataforma)], ["Status", g.status], ["Lançamento oficial", g.lancamento || (g.emBreve ? "A definir" : "")], ["Versão", g.versao], ["Licença", g.licenca], ["Criado por", "DhaaankMK"]].forEach(function (f) {
      if (!f[1]) return;
      var d = el("div");
      d.appendChild(el("dt", null, f[0]));
      d.appendChild(el("dd", null, f[1]));
      facts.appendChild(d);
    });

    var links = document.getElementById("pf-links");
    links.textContent = "";
    if (g.plataforma === "roblox") {
      links.appendChild(linkBtn("Jogar no Roblox", g.roblox, "btn-roblox", false, g.emBreve));
    } else {
      links.appendChild(linkBtn("GitHub", g.github, "btn-github", false, g.emBreve));
      links.appendChild(linkBtn("itch.io", g.itch, "btn-itch", false, g.emBreve));
      links.appendChild(linkBtn("Baixar direto", g.arquivo, "btn-discord", true, g.emBreve));
    }
    if (!dlg.open) { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", ""); }
  }
  function closeProfile(fromRouter) {
    if (dlg.open) { if (dlg.close) dlg.close(); else dlg.removeAttribute("open"); }
    if (!fromRouter && /^#jogo-/.test(location.hash)) location.hash = "jogos";
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} lastFocus = null; }
  }
  document.getElementById("pf-close").addEventListener("click", function () { closeProfile(false); });
  dlg.addEventListener("click", function (e) { if (e.target === dlg) closeProfile(false); });
  dlg.addEventListener("cancel", function (e) { e.preventDefault(); closeProfile(false); });

  emptyEl.textContent = "Carregando jogos...";
  emptyEl.hidden = false;
  fetch("jogos.json", { cache: "no-cache" })
    .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then(function (data) {
      var list = Array.isArray(data) ? data : (data && Array.isArray(data.jogos) ? data.jogos : []);
      var seen = {};
      all = list.map(normalize).filter(function (g) {
        if (!g) return false;
        if (seen[g.id]) { console.warn("jogos.json: nome repetido \"" + g.nome + "\" (ignorado)"); return false; }
        seen[g.id] = true; return true;
      });
      emptyEl.textContent = "Nenhum jogo nessa plataforma ainda.";
      renderGames();
      var h = location.hash.slice(1);
      if (h.indexOf("jogo-") === 0) { var g = findGame(h.slice(5)); if (g) openProfile(g); }
    })
    .catch(function (err) {
      console.error("Não foi possível ler jogos.json:", err);
      emptyEl.textContent = location.protocol === "file:"
        ? "Abra o site por um servidor local (use o Abrir-site.bat) ou pelo GitHub Pages: o navegador bloqueia a leitura do jogos.json em arquivos abertos direto do disco."
        : "Não foi possível carregar a lista de jogos agora. Tente recarregar a página.";
      emptyEl.hidden = false;
    });

  // Abas (sem rolagem de página). Usa só #nome no endereço.
  var names = ["home", "jogos", "sobre", "video"];
  var tabEls = names.map(function (n) { return document.getElementById("t-" + n); });
  function show(name, silent) {
    var gameId = null;
    if (name === "social" || name === "regras") name = "sobre"; // links antigos
    if (name.indexOf("jogo-") === 0) { gameId = name.slice(5); name = "jogos"; }
    if (names.indexOf(name) < 0) name = "home";
    names.forEach(function (n, i) {
      var on = n === name;
      tabEls[i].setAttribute("aria-selected", String(on));
      tabEls[i].tabIndex = on ? 0 : -1;
      document.getElementById("p-" + n).hidden = !on;
    });
    document.getElementById("main").scrollTop = 0;
    if (name !== "video") document.querySelectorAll("video").forEach(function (v) { v.pause(); });
    if (!silent) play("click");
    if (gameId) { var g = findGame(gameId); if (g) openProfile(g); else closeProfile(true); }
    else closeProfile(true);
  }
  function go(name) { if (location.hash !== "#" + name) location.hash = name; else show(name); }
  tabEls.forEach(function (t, i) {
    t.addEventListener("click", function () { go(names[i]); });
    t.addEventListener("keydown", function (e) {
      var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      var j = (i + d + names.length) % names.length;
      tabEls[j].focus(); go(names[j]);
    });
  });
  document.querySelectorAll("[data-go]").forEach(function (a) {
    a.addEventListener("click", function (e) { e.preventDefault(); go(a.getAttribute("data-go")); });
  });
  window.addEventListener("hashchange", function () { show(location.hash.slice(1)); });
  show(location.hash.slice(1), true);

  // Copiar convite do Discord
  var copyBtn = document.getElementById("copy");
  var status = document.getElementById("status");
  copyBtn.addEventListener("click", function () {
    var link = copyBtn.getAttribute("data-link");
    function done() { status.textContent = "Convite copiado."; play("ok"); }
    function fail() { status.textContent = "Não deu para copiar. Use: " + link; play("erro"); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(done, fail);
    } else { fail(); }
    setTimeout(function () { status.textContent = ""; }, 4000);
  });

  // Easter egg: clique 5 vezes na logo
  var clicks = 0, timer;
  document.getElementById("logo").addEventListener("click", function () {
    clicks++;
    clearTimeout(timer);
    timer = setTimeout(function () { clicks = 0; }, 1500);
    if (clicks >= 5) { clicks = 0; spawnFace(); }
  });
  function spawnFace() {
    play("aviso");
    var face = document.createElement("div");
    face.className = "hiding-face";
    face.textContent = "\uD83E\uDD78";
    face.setAttribute("aria-hidden", "true");
    face.style.left = "-15vw";
    face.style.top = (Math.random() * 60 + 10) + "vh";
    document.body.appendChild(face);
    setTimeout(function () {
      face.style.left = "110vw";
      face.style.top = (Math.random() * 60 + 10) + "vh";
    }, 50);
    setTimeout(function () { face.remove(); }, 4500);
  }
})();
