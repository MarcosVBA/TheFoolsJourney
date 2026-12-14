"use strict";

const Arcano = (() => {
  const limits = { life: 25, knowledge: 3, bag: 3 };
  const difficultyLimits = {
    easy: { life: 25, bag: 3, knowledge: 3 },
    medium: { life: 25, bag: 2, knowledge: 2 },
    hard: { life: 20, bag: 2, knowledge: 2 },
    extreme: { life: 16, bag: 1, knowledge: 2 }
  };
  const names = ["O Louco", "O Mago", "A Sacerdotisa", "A Imperatriz", "O Imperador",
    "O Hierofante", "Os Enamorados", "O Carro", "A Força", "O Eremita",
    "A Roda da Fortuna", "A Justiça", "O Enforcado", "A Morte", "A Temperança",
    "O Diabo", "A Torre", "A Estrela", "A Lua", "O Sol", "O Julgamento", "O Mundo"];
  const ranks = ["Ás", "Dois", "Três", "Quatro", "Cinco", "Seis", "Sete", "Oito",
    "Nove", "Dez", "Pajem", "Cavaleiro", "Rainha", "Rei"];
  const suits = [
    ["cups", "Copas", "life", "Vitalidade"],
    ["wands", "Paus", "strength", "Força"],
    ["swords", "Espadas", "will", "Vontade"],
    ["pentacles", "Ouros", "knowledge", "Conhecimentos"]
  ];
  const code = number => String(number).padStart(2, "0");
  const majors = names.map((name, number) => ({
    id: "major-" + code(number), name, impact: number
  }));
  const minors = suits.flatMap(([suit, name, resource, label]) => ranks.map((rank, index) => ({
    id: suit + "-" + code(index + 1), name: rank + " de " + name,
    value: index === 0 ? 0 : resource === "knowledge" ? 1 : index < 10 ? index + 1 : 0,
    ace: index === 0,
    helper: resource !== "knowledge" && index >= 10,
    numbered: index >= 1 && index <= 9,
    resource, label
  })));

  function shuffle(deck, random) {
    for (let index = deck.length - 1; index > 0; index--) {
      const other = Math.floor(random() * (index + 1));
      [deck[index], deck[other]] = [deck[other], deck[index]];
    }
  }

  function start(random = Math.random, difficulty = "easy") {
    const legacyLimits = {
      30: { life: 30, bag: 3, knowledge: 3 },
      25: difficultyLimits.easy,
      20: difficultyLimits.hard,
      16: difficultyLimits.extreme
    };
    const settings = typeof difficulty === "number"
      ? legacyLimits[difficulty] : difficultyLimits[difficulty];
    if (!settings || (typeof difficulty !== "number" && !Object.hasOwn(difficultyLimits, difficulty))) {
      throw new RangeError("Dificuldade inválida");
    }
    const { life: maxLife, bag: maxBag, knowledge: maxKnowledge } = settings;
    const deck = [...majors.slice(1), ...minors];
    shuffle(deck, random);
    return {
      deck, field: Array(4).fill(null), bag: [], discard: [],
      life: maxLife, maxLife, maxBag, maxKnowledge,
      equipment: { strength: null, will: null }, knowledge: [],
      chapter: 0, resolved: 0, status: "playing"
    };
  }

  function openAdventure(state) {
    const opened = [];
    state.chapter++;
    state.field.forEach((card, index) => {
      if (card || !state.deck.length) return;
      state.field[index] = state.deck.pop();
      opened.push(index);
    });
    finish(state);
    return opened;
  }

  function deal(state) {
    if (state.status !== "playing" || !state.deck.length) return [];
    const count = state.field.filter(Boolean).length;
    if (count === 1 || (state.chapter === 0 && count === 0)) return openAdventure(state);
    return [];
  }

  function impactOf(card) {
    return card.remaining ?? card.impact;
  }

  function pileCards(card) {
    return [card, ...(card.attachments ?? [])];
  }

  function equipmentCards(item) {
    const cards = item.helper ? [item.card, item.helper] : [item.card];
    return cards.concat(item.challenges.flatMap(pileCards));
  }

  function healingOf(card) {
    return card.value * (card.attachments?.length ? 2 : 1);
  }

  function challengeOptions(state, card) {
    const impact = impactOf(card);
    const will = state.equipment.will?.remaining ?? 0;
    const strength = Math.min(impact, state.equipment.strength?.remaining ?? 0);
    return [
      { id: "weaken", label: `Usar Vontade · reduzir ${Math.min(will, impact)} de impacto`, disabled: will === 0 },
      { id: "endure", label: `Usar ${strength} de Força · −${impact - strength} vida`, disabled: strength === 0 },
      { id: "face", label: `Enfrentar · −${impact} vida` }
    ];
  }

  function helperOptions(state, helper) {
    if (!state.knowledge.length) return [];
    if (helper.resource !== "life") {
      const item = state.equipment[helper.resource];
      if (!item?.card.numbered || item.helper || item.remaining !== item.card.value) return [];
      return [{
        id: "attach", label: `Ajudar ${item.card.name} · dobrar para ${item.remaining * 2}`, chooseKnowledge: true
      }];
    }
    return ["field", "bag"].flatMap(source => state[source].flatMap((card, index) => {
      if (!card?.numbered || card.resource !== helper.resource || card.attachments?.length) return [];
      const place = source === "field" ? "campo" : "Bolsa";
      return [{
        id: `help:${source}:${index}`, label: `Ajudar ${card.name} (${place}) · dobrar para ${card.value * 2}`,
        chooseKnowledge: true
      }];
    }));
  }

  function options(state, source, index) {
    const card = state[source]?.[index];
    if (state.status !== "playing" || !card || !["field", "bag"].includes(source)) return [];
    if (card.impact) return challengeOptions(state, card);
    const actions = [];
    if (card.ace) {
      if (state.deck.length || state.field.some(candidate => candidate && candidate !== card)) {
        actions.push({ id: "chance", label: "Arriscar · embaralhar o campo e distribuir nova aventura" });
      }
    } else if (card.helper) {
      actions.push(...helperOptions(state, card));
    } else if (card.resource === "knowledge") {
      actions.push({ id: "use", label: "Coletar 1 Conhecimento",
        disabled: state.knowledge.length >= (state.maxKnowledge ?? limits.knowledge) });
    } else if (card.resource !== "life") {
      actions.push({ id: "equip", label: `Equipar · ${card.value} de ${card.label}`, disabled: Boolean(state.equipment[card.resource]) });
    } else {
      const gain = Math.min(healingOf(card), (state.maxLife ?? limits.life) - state.life);
      actions.push({ id: "use", label: `Receber +${gain} ${card.label}`, disabled: gain === 0 });
    }
    if (source === "field") actions.push({ id: "store", label: "Guardar na bolsa",
      disabled: state.bag.length >= (state.maxBag ?? limits.bag) });
    if (!card.attachments?.length) actions.push({ id: "discard", label: "Descartar" });
    return actions;
  }

  function play(state, source, index, action, knowledgeIndex, random = Math.random) {
    const option = options(state, source, index).find(option => option.id === action && !option.disabled);
    if (!option || (option.chooseKnowledge &&
        (!Number.isInteger(knowledgeIndex) || !state.knowledge[knowledgeIndex]))) return false;

    const card = state[source][index];
    if (action === "chance") return { opened: takeChance(state, source, index, random) };
    if (option.chooseKnowledge) state.discard.push(...state.knowledge.splice(knowledgeIndex, 1));
    if (card.impact) {
      resolveChallenge(state, index, card, action);
    } else {
      playResource(state, source, index, card, action);
    }
    finish(state);
    return { opened: deal(state) };
  }

  function takeChance(state, source, index, random) {
    state.discard.push(remove(state, source, index));
    for (const card of state.field.filter(Boolean)) {
      // As cartas voltam soltas e os Desafios recuperam o impacto impresso.
      const { attachments = [], remaining, ...baseCard } = card;
      state.deck.push(baseCard, ...attachments);
    }
    state.field.fill(null);
    shuffle(state.deck, random);
    return openAdventure(state);
  }

  function playResource(state, source, index, card, action) {
    if (action.startsWith("help:")) {
      const [, targetSource, targetPosition] = action.split(":");
      const targetIndex = Number(targetPosition);
      const target = state[targetSource][targetIndex];
      state[targetSource][targetIndex] = { ...target, attachments: [card] };
      remove(state, source, index);
      return;
    }
    remove(state, source, index);
    switch (action) {
      case "equip":
        state.equipment[card.resource] = { card, helper: null, remaining: card.value, challenges: [] };
        return;
      case "attach": {
        const item = state.equipment[card.resource];
        item.helper = card;
        item.remaining *= 2;
        return;
      }
      case "store":
        state.bag.push(card);
        return;
      case "use":
        if (card.resource === "knowledge") {
          state.knowledge.push(card);
          return;
        }
        state.life = Math.min(state.maxLife ?? limits.life, state.life + healingOf(card));
        break;
    }
    state.discard.push(...pileCards(card));
  }

  function unequip(state, resource) {
    const item = state.equipment[resource];
    state.equipment[resource] = null;
    return item;
  }

  function resolveChallenge(state, index, card, action) {
    const impact = impactOf(card);
    switch (action) {
      case "weaken": {
        const will = unequip(state, "will");
        const remaining = impact - will.remaining;
        const challenge = { ...card, attachments: [...(card.attachments ?? []), ...equipmentCards(will)] };
        if (remaining > 0) {
          state.field[index] = { ...challenge, remaining };
          return;
        }
        state.discard.push(...pileCards(challenge));
        break;
      }
      case "endure": {
        const item = state.equipment.strength;
        const absorbed = Math.min(impact, item.remaining);
        item.remaining -= absorbed;
        item.challenges.push(card);
        if (item.remaining === 0) state.discard.push(...equipmentCards(unequip(state, "strength")));
        state.life -= impact - absorbed;
        break;
      }
      case "face":
        state.life -= impact;
        state.discard.push(...pileCards(card));
        break;
    }
    state.field[index] = null;
    if (state.life > 0) state.resolved++;
  }

  function remove(state, source, index) {
    if (source === "bag") return state.bag.splice(index, 1)[0];
    const card = state.field[index];
    state.field[index] = null;
    return card;
  }

  function finish(state) {
    const lastChallengeResolved = !state.deck.length && !state.field.some(card => card?.impact);
    if (state.life <= 0) {
      state.status = state.life === 0 && lastChallengeResolved ? "draw" : "lost";
      state.life = 0;
    } else if (lastChallengeResolved) {
      state.status = "won";
    }
  }

  function decideDraw(state, outcome) {
    if (state.status !== "draw" || !["won", "lost"].includes(outcome)) return false;
    state.status = outcome;
    if (outcome === "won") state.resolved++;
    return true;
  }

  return { start, deal, impactOf, pileCards, equipmentCards, healingOf, options, play, decideDraw, limits, difficultyLimits, fool: majors[0] };
})();
