"use strict";

const byId = id => document.getElementById(id);
const spots = Array.from({ length: 4 }, (_, index) => byId("spot" + index));
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let state;
let selection;
let dealing = false;
let message = "";
let defeatTimer;

function art(card) {
  const img = document.createElement("img");
  img.src = "cartas/" + card.id + ".jpg";
  img.alt = card.name;
  img.title = card.name;
  img.draggable = false;
  return img;
}

function tilt(element) {
  element.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse" || reducedMotion.matches) return;
    const rect = element.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    element.style.setProperty("--rx", (-y * 20) + "deg");
    element.style.setProperty("--ry", (x * 20) + "deg");
    element.style.setProperty("--dx", (x * 8) + "px");
    element.style.setProperty("--dy", (y * 8) + "px");
  });
  element.addEventListener("pointerleave", () => {
    for (const property of ["--rx", "--ry", "--dx", "--dy"]) element.style.removeProperty(property);
  });
}

function cardButton(card, source, index) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "card";
  button.dataset.slot = source + index;
  button.classList.toggle("challenge", Boolean(card.impact));
  button.disabled = dealing || state.status !== "playing";
  const figure = document.createElement("span");
  figure.className = "portrait";
  figure.append(art(card));
  const attachments = card.attachments ?? [];
  if (attachments.length) {
    button.classList.add("has-attachments");
    figure.classList.add("art-stack");
    attachments.forEach((attached, index) => {
      const image = art(attached);
      image.style.marginTop = (index + 1) * 22 + "px";
      figure.append(image);
    });
  }
  const badge = document.createElement("span");
  badge.className = "value";
  const value = card.resource === "life" ? Arcano.healingOf(card) : card.value;
  badge.textContent = card.impact ? "−" + Arcano.impactOf(card) :
    card.ace ? "Chance" : card.helper ? "Ajudante" : "+" + value;
  button.append(figure, badge);
  const name = [card.name + " " + badge.textContent, ...attachments.map(card => card.name)].join(", ");
  button.setAttribute("aria-label", name);
  button.addEventListener("click", () => {
    if (dealing) return;
    if (source === "bag" && performTarget("bag")) return;
    if (performTarget(source + index)) return;
    if (card.helper && selection?.source === "bag") {
      const action = "help:bag:" + selection.index;
      if (Arcano.options(state, source, index).some(option => option.id === action && !option.disabled)) {
        selection = { source, index, action };
        render();
        return;
      }
    }
    selection = selection?.source === source && selection?.index === index ? null : { source, index };
    render();
  });
  tilt(button);
  const wrapper = document.createElement("div");
  wrapper.className = "card-wrapper";
  wrapper.append(button);
  const zoom = document.createElement("button");
  zoom.type = "button";
  zoom.className = "zoom";
  const icon = document.createElement("img");
  icon.src = "icones/lupa.svg";
  icon.alt = "";
  zoom.append(icon);
  zoom.setAttribute("aria-label", "Ampliar " + card.name);
  zoom.addEventListener("click", () => {
    if (source === "bag" && performTarget("bag")) return;
    const content = byId("zoomContent");
    content.replaceChildren(art(card));
    const title = document.createElement("p");
    title.textContent = card.name;
    content.append(title);
    byId("zoomDialog").showModal();
  });
  wrapper.append(zoom);
  return wrapper;
}

function actionButton(label, callback, disabled = false) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.disabled = disabled;
  button.addEventListener("click", callback);
  byId("actions").append(button);
}

function combatEffect(element, keyframes, options) {
  if (!reducedMotion.matches && element?.animate) return element.animate(keyframes, options);
}

function showCombatUse(action, challenge, impactLost = 0) {
  if (reducedMotion.matches) return;
  const resource = action === "weaken" ? byId("willCards") :
    action === "endure" ? byId("strengthCards") : null;
  if (!resource) return;
  const color = action === "weaken" ? "#2f87bd" : "#d58b1c";
  const pulse = [
    { filter: "drop-shadow(0 0 0 transparent)", transform: "scale(1)" },
    { filter: `drop-shadow(0 0 12px ${color})`, transform: "scale(1.06)", offset: .45 },
    { filter: "drop-shadow(0 0 0 transparent)", transform: "scale(1)" }
  ];
  combatEffect(resource, pulse, { duration: 600, easing: "ease-out" });
  const challengePulse = action === "weaken" ? [
    { filter: "brightness(1)" },
    { filter: "sepia(1) saturate(5) hue-rotate(310deg)", offset: .35 },
    { filter: "brightness(1)" }
  ] : pulse;
  const animation = combatEffect(challenge, challengePulse, { duration: 600, easing: "ease-out" });
  const loss = action === "weaken" && challenge ? showLossNumber(challenge, impactLost) : null;
  return Promise.allSettled([animation?.finished, loss]);
}

function showLossNumber(container, amount) {
  if (amount <= 0 || reducedMotion.matches || !container?.animate) return;
  const loss = document.createElement("span");
  loss.className = "life-loss";
  loss.textContent = "−" + amount;
  loss.setAttribute("aria-hidden", "true");
  container.append(loss);
  const animation = loss.animate([
    { opacity: 0, transform: "translate(-50%, 0) scale(.8)" },
    { opacity: 1, transform: "translate(-50%, -12px) scale(1.1)", offset: .25 },
    { opacity: 0, transform: "translate(-50%, -45px) scale(1)" }
  ], { duration: 1100, easing: "ease-out" });
  return animation.finished.then(() => loss.remove(), () => loss.remove());
}

function showLifeLoss(amount) {
  if (amount <= 0 || reducedMotion.matches) return;
  const fool = byId("fool");
  combatEffect(fool, [
    { transform: "translateX(0)", filter: "brightness(1)" },
    { transform: "translateX(-6px)", filter: "sepia(1) saturate(5) hue-rotate(310deg)", offset: .25 },
    { transform: "translateX(5px)", offset: .5 },
    { transform: "translateX(0)", filter: "brightness(1)" }
  ], { duration: 550, easing: "ease-out" });
  showLossNumber(fool.parentElement, amount);
}

function showDefeat() {
  byId("gameView").classList.add("defeated");
  document.body.classList.add("defeated");
  const defeatedState = state;
  const openDefeatDialog = () => {
    const dialog = byId("defeatDialog");
    if (state === defeatedState && state.status === "lost" && !byId("gameView").hidden && !dialog.open) dialog.showModal();
  };
  clearTimeout(defeatTimer);
  if (reducedMotion.matches) {
    openDefeatDialog();
    return;
  }
  combatEffect(byId("fool"), [
    { filter: "grayscale(0)", transform: "rotate(0)" },
    { filter: "grayscale(1)", transform: "rotate(-5deg)" }
  ], { duration: 1200, delay: 350, easing: "ease-in-out", fill: "backwards" });
  defeatTimer = setTimeout(openDefeatDialog, 1750);
}

function playCard(source, index, card, action, knowledgeIndex) {
  const life = state.life;
  const result = Arcano.play(state, source, index, action, knowledgeIndex);
  if (!result) return;
  selection = null;

  const challenge = state.field[index];
  const weakened = card.impact && challenge?.id === card.id;
  const updates = {
    chance: "O Ás devolveu o campo ao baralho e abriu uma nova aventura.",
    store: `${card.name} foi para a Bolsa.`,
    equip: `${card.name} foi para o equipamento de ${card.label}.`,
    attach: `${card.name} dobrou o valor do equipamento.`,
    use: card.resource === "knowledge" ? `${card.name} foi para os Conhecimentos.` :
      `${card.name} recuperou ${state.life - life} de Vitalidade.`
  };
  if (state.status === "draw") {
    message = `A Vitalidade chegou exatamente a zero ao enfrentar ${card.name}.`;
  } else if (weakened) {
    message = `${card.name} agora tem ${Arcano.impactOf(challenge)} de impacto.`;
  } else if (card.impact) {
    message = `${card.name} foi superado.`;
  } else if (action.startsWith("help:")) {
    message = `${card.name} preparou uma cura dobrada.`;
  } else {
    message = updates[action] ?? `${card.name} foi para o descarte.`;
  }

  if (result.opened.length) {
    showArrival(result.opened);
  } else {
    render();
    focusTable(weakened ? [index] : []);
  }
  showLifeLoss(life - state.life);
  if (state.status === "lost") showDefeat();
}

function targetsForSelection() {
  const card = selection && state[selection.source]?.[selection.index];
  if (!card) return [];
  if (selection.action) {
    return state.knowledge.map((knowledge, index) => ({
      target: "knowledge" + index, label: "Gastar " + knowledge.name, knowledgeIndex: index
    }));
  }
  return Arcano.options(state, selection.source, selection.index)
    .filter(option => !option.disabled)
    .map(option => {
      let target;
      if (option.id === "face") target = "fool";
      else if (option.id === "weaken") target = "willCards";
      else if (option.id === "endure") target = "strengthCards";
      else if (option.id === "discard") target = "discard";
      else if (option.id === "chance") target = "deck";
      else if (option.id === "store") target = "bag";
      else if (option.id === "attach" || option.id === "equip") target = card.resource + "Cards";
      else if (option.id === "use") target = card.resource === "life" ? "fool" : "knowledgeCards";
      else if (option.id.startsWith("help:")) {
        const [, source, index] = option.id.split(":");
        target = source + index;
      }
      return { ...option, target };
    }).filter(option => option.target);
}

function performTarget(target) {
  if (dealing || state.status !== "playing") return false;
  const option = targetsForSelection().find(option => option.target === target);
  if (!option) return false;
  const { source, index } = selection;
  const card = state[source][index];
  if (selection.action) {
    animateAction(source, index, card, selection.action, option.knowledgeIndex);
  } else if (option.chooseKnowledge) {
    selection.action = option.id;
    render();
  } else {
    animateAction(source, index, card, option.id);
  }
  return true;
}

async function animateAction(source, index, card, action, knowledgeIndex) {
  if (dealing) return;
  const selected = document.querySelector('[data-slot="' + source + index + '"]');
  let origin = selected;
  let destination = targetsForSelection().find(option => option.id === action)?.target;
  if (selection.action) {
    destination = action === "attach" ? card.resource + "Cards" :
      action.replace("help:", "").replace(":", "");
  }
  if (action === "weaken") { origin = byId("willCards"); destination = source + index; }
  if (action === "endure") destination = "strengthCards";
  if (action === "face") destination = "discard";
  const target = document.querySelector('[data-slot="' + destination + '"]') || document.getElementById(destination);
  dealing = true;
  if (!reducedMotion.matches && origin && target && origin.animate) {
    const from = origin.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    const ghost = art(action === "weaken" ? state.equipment.will.card : card);
    ghost.className = "flying-card";
    Object.assign(ghost.style, { left: from.left + "px", top: from.top + "px",
      width: from.width + "px", height: from.height + "px" });
    document.body.append(ghost);
    try {
      await ghost.animate([
        { transform: "translate(0, 0)", opacity: 1 },
        { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(.65)`, opacity: .6 }
      ], { duration: 430, easing: "ease-in-out", fill: "forwards" }).finished;
    } finally { ghost.remove(); }
  }
  if (card.impact) {
    const impactLost = action === "weaken" ? Math.min(Arcano.impactOf(card), state.equipment.will.remaining) : 0;
    await showCombatUse(action, spots[index], impactLost);
  }
  dealing = false;
  playCard(source, index, card, action, knowledgeIndex);
}

function markTargets() {
  const targets = targetsForSelection();
  document.querySelectorAll(".valid-target").forEach(element => {
    element.classList.remove("valid-target");
    element.removeAttribute("title");
  });
  for (const option of targets) {
    const element = document.querySelector('[data-slot="' + option.target + '"]') ||
      document.getElementById(option.target);
    if (!element) continue;
    element.classList.add("valid-target");
    element.title = option.label;
  }
  return targets;
}

function updateActions(focus = false) {
  const actions = byId("actions");
  actions.replaceChildren();
  document.querySelectorAll(".valid-target").forEach(element => element.classList.remove("valid-target"));
  document.querySelectorAll("[data-slot]").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.slot === (selection?.source + selection?.index)));
  });

  const card = selection && state[selection.source][selection.index];
  let title = "Escolha uma carta";
  let detail = message || "Revele os recursos da mesa e resolva os desafios.";
  if (dealing) {
    title = "Distribuindo cartas…";
    detail = "";
  } else if (state.status === "draw") {
    title = "Empate no último Desafio";
    detail = `${message} Pelo que aconteceu na jornada, o Louco venceu ou perdeu?`;
    for (const [outcome, label] of [["won", "Considerar vitória"], ["lost", "Considerar derrota"]]) {
      actionButton(label, () => {
        if (Arcano.decideDraw(state, outcome)) {
          render();
          focusTable([]);
          if (outcome === "lost") showDefeat();
        }
      });
    }
  } else if (state.status !== "playing") {
    title = state.status === "won" ? "Travessia concluída" : "A jornada termina aqui";
    detail = state.status === "won"
      ? (state.life === 0 ? "A jornada terminou com uma vitória decidida pela história."
        : `O Louco chegou ao fim com ${state.life} de Vitalidade.`)
      : `O Louco superou ${state.resolved} de 21 Desafios antes de cair.`;
    if (state.status === "won") actionButton("Jogar novamente", newGame);
  } else if (card) {
    title = card.name;
    const targets = markTargets();
    detail = selection.action ? "Escolha a carta de Conhecimento que será gasta." :
      describe(card) + (targets.length ? " Escolha um destino iluminado." : " Nenhuma ação disponível.");
    actionButton("Cancelar seleção", () => { selection = null; render(); });
  }
  byId("selection").textContent = title;
  byId("message").textContent = detail;
  if (focus) actions.querySelector("button:not(:disabled)")?.focus({ preventScroll: true });
}

function describe(card) {
  const resource = card.resource;
  const item = state.equipment[resource];
  const attachments = card.attachments?.map(card => card.name).join(", ");
  if (card.impact) {
    return attachments ? `Impacto restante ${Arcano.impactOf(card)} de ${card.impact}. Cartas anexadas incluem ${attachments}.`
      : `Impacto ${card.impact}`;
  }
  if (card.ace) {
    return "Descarte o Ás, embaralhe todas as cartas do campo de volta no baralho e abra uma nova aventura.";
  }
  if (card.helper) {
    if (!state.knowledge.length) return "Você precisa de 1 Conhecimento para usar este Ajudante.";
    if (resource === "life") return "Gaste 1 Conhecimento para preparar uma cura dobrada no campo ou na Bolsa.";
    return "Dobra uma carta equipada de 2 a 10 do mesmo naipe, ainda sem uso e sem Ajudante.";
  }
  if (item) return `Esgote ${item.card.name} antes de equipar outra carta.`;
  if (attachments) return `+${Arcano.healingOf(card)} de Vitalidade com ${attachments}.`;
  return `+${card.value} de ${card.label}`;
}

function render() {
  byId("deckLabel").textContent = "Baralho · " + state.deck.length;
  byId("deck").classList.toggle("exhausted", !state.deck.length);
  byId("discardLabel").textContent = "Descarte · " + state.discard.length;
  const discard = byId("discard");
  discard.classList.toggle("card-back", state.discard.length > 0);
  discard.textContent = state.discard.length ? "" : "◇";
  for (const [index, spot] of spots.entries()) {
    const card = state.field[index];
    spot.replaceChildren(card ? cardButton(card, "field", index) : "◇");
  }
  byId("bag").replaceChildren(...state.bag.map((card, index) => cardButton(card, "bag", index)));
  byId("bagCount").textContent = state.bag.length + " / " + (state.maxBag ?? Arcano.limits.bag);
  byId("knowledgeCards").replaceChildren(...state.knowledge.map((card, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.slot = "knowledge" + index;
    button.append(art(card));
    button.setAttribute("aria-label", card.name);
    button.addEventListener("click", () => {
      if (!performTarget("knowledge" + index)) performTarget("knowledgeCards");
    });
    return button;
  }));
  byId("knowledge").textContent = state.knowledge.length + " / " + (state.maxKnowledge ?? Arcano.limits.knowledge);
  for (const resource of ["strength", "will"]) {
    const item = state.equipment[resource];
    const slot = byId(resource + "Cards");
    const cards = item ? Arcano.equipmentCards(item) : [];
    slot.replaceChildren();
    if (cards.length) {
      const stack = document.createElement("span");
      stack.className = "equipment-stack";
      cards.forEach((card, index) => {
        const image = art(card);
        image.style.marginTop = index * 22 + "px";
        stack.append(image);
      });
      slot.append(stack);
    }
    byId(resource).textContent = item?.remaining ?? "Vazio";
  }
  byId("life").textContent = state.life + " / " + (state.maxLife ?? Arcano.limits.life);
  updateActions();
}

function focusTable(preferred) {
  const next = preferred.map(index => spots[index].querySelector(".card:not(:disabled)")).find(Boolean)
    ?? document.querySelector(".card:not(:disabled), #actions button:not(:disabled)");
  next?.focus({ preventScroll: true });
}

async function showArrival(opened) {
  dealing = true;
  render();
  if (!reducedMotion.matches) {
    const start = byId("deck").getBoundingClientRect();
    const animations = opened.map((index, order) => {
      const card = spots[index].querySelector(".card");
      const end = card.getBoundingClientRect();
      const x = start.left + (start.width - end.width) / 2 - end.left;
      const y = start.top + (start.height - end.height) / 2 - end.top;
      const timing = { duration: 620, delay: order * 115, fill: "both", easing: "cubic-bezier(.2,.75,.3,1)" };
      const flight = card.animate([
        { transform: `translate(${x}px,${y}px) rotate(11deg) scale(.9)`, zIndex: 5 },
        { transform: "translate(0,-10px) rotate(-3deg)", zIndex: 5, offset: .72 },
        { transform: "translate(0,0) rotate(0)", zIndex: 5 }
      ], timing);
      card.classList.add("dealing");
      card.firstElementChild.animate([
        { transform: "rotateY(180deg)" },
        { transform: "rotateY(180deg)", offset: .4 },
        { transform: "rotateY(0)" }
      ], timing);
      return flight.finished;
    });
    await Promise.allSettled(animations);
  }
  dealing = false;
  render();
  focusTable(opened);
}

function newGame() {
  if (dealing) return;
  clearTimeout(defeatTimer);
  document.body.classList.remove("defeated");
  byId("gameView").classList.remove("defeated");
  if (byId("defeatDialog").open) byId("defeatDialog").close();
  for (const element of [byId("fool"), document.querySelector(".table")]) {
    element?.getAnimations?.().forEach(animation => animation.cancel());
  }
  state = Arcano.start(Math.random, byId("difficulty").value);
  selection = null;
  message = "";
  showArrival(Arcano.deal(state));
}

function showGame() {
  byId("startMenu").hidden = true;
  byId("gameView").hidden = false;
}

for (const id of ["fool", "deck", "discard", "bag", "strengthCards", "willCards", "knowledgeCards"]) {
  const element = byId(id);
  if (["bag", "strengthCards", "willCards", "knowledgeCards"].includes(id)) {
    element.tabIndex = 0;
    element.setAttribute("role", "button");
    element.addEventListener("keydown", event => {
      if (event.target === element && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        performTarget(id);
      }
    });
  }
  element.addEventListener("click", event => {
    if (event.target.closest("[data-slot]")) return;
    performTarget(id);
  });
}
byId("fool").append(art(Arcano.fool));
tilt(byId("fool"));
tilt(byId("deck"));
function updateDifficultyDetails() {
  const { life, bag, knowledge } = Arcano.difficultyLimits[byId("difficulty").value];
  byId("difficultyDetails").textContent =
    `Vitalidade ${life} · Bolsa ${bag} · Conhecimentos ${knowledge}`;
}
byId("difficulty").addEventListener("change", updateDifficultyDetails);
byId("settings").addEventListener("click", () => {
  if (dealing) return;
  clearTimeout(defeatTimer);
  document.body.classList.remove("defeated");
  byId("gameView").hidden = true;
  byId("startMenu").hidden = false;
  byId("resumeGame").hidden = state.status !== "playing";
  byId("nextGameNotice").hidden = state.status !== "playing";
  byId("startGame").textContent = state.status === "playing" ? "Nova partida" : "Jogar";
  updateDifficultyDetails();
  (state.status === "playing" ? byId("resumeGame") : byId("startGame")).focus();
});
byId("startGame").addEventListener("click", () => {
  if (dealing || (state?.status === "playing" && !confirm("Começar outra partida?"))) return;
  showGame();
  newGame();
});
byId("resumeGame").addEventListener("click", () => {
  if (!state) return;
  showGame();
  focusTable([]);
});
byId("menuHelp").addEventListener("click", () => byId("rules").showModal());
byId("help").addEventListener("click", () => byId("rules").showModal());
byId("defeatDialog").addEventListener("cancel", event => event.preventDefault());
byId("defeatRestart").addEventListener("click", () => newGame());
byId("defeatMenu").addEventListener("click", () => {
  byId("defeatDialog").close();
  byId("settings").click();
  byId("resumeGame").hidden = true;
  byId("nextGameNotice").hidden = true;
  byId("startGame").textContent = "Jogar";
  byId("startGame").focus();
});
byId("restart").addEventListener("click", () => {
  if (!dealing && (state.status !== "playing" || confirm("Começar outra partida?"))) newGame();
});
updateDifficultyDetails();
