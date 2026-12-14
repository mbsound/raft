// A suite runs several tests one after another as a single flow, for techs who
// shouldn't have to know which tests a piece of gear needs. Each part keeps its
// own state, saves to its own test's history, and hands on to the next part
// where it would have shown its result; the suite ends on one combined result.
//
// A part's steps are taken as they are, minus its result step. Their ids get
// the part's key in front ('response:measure'), and everything that reads the
// run's state is given the part's own slice of it.

import { escHtml, titleCase } from './common.js';

const RANK = { ok: 0, warn: 1, bad: 2 };

/**
 * `parts`: [{ key, test }] in order. `restart` is the step the result's main
 * button goes back to (default: the first). `resultAction(states)` is the
 * result's "Your part" text; `note` a line under the combined verdict.
 */
export function createSuite({ id, name, summary, group, gear, parts, resultAction, restart }) {
  const steps = [];
  const sub = (s, key) => (s[key] ??= {});
  const hist = (s, key) => ((s.__history ??= {})[key] ??= []);

  parts.forEach(({ key, test }, i) => {
    const own = test.steps.filter((st) => !st.result);
    const resultIds = new Set(test.steps.filter((st) => st.result).map((st) => st.id));
    const after = parts[i + 1] ? `${parts[i + 1].key}:${parts[i + 1].test.steps[0].id}` : 'result';
    // a part's "go to my result" becomes "go on to the next part"
    const mapNext = (target) => (target == null ? target : resultIds.has(target) ? after : typeof target === 'string' ? `${key}:${target}` : target);
    own.forEach((st, j) => {
      const fn = (f, wrap) => (typeof f === 'function' ? wrap(f) : f);
      const step = {
        ...st,
        id: `${key}:${st.id}`,
        stateKey: key, // where this part's state lives, for a reused calibration
        intro: fn(st.intro, (f) => (s) => f(sub(s, key), hist(s, key))),
        action: fn(st.action, (f) => (s) => f(sub(s, key), hist(s, key))),
        fields: fn(st.fields, (f) => (s) => f(sub(s, key))),
        connection: fn(st.connection, (f) => (form, s) => f(form, sub(s ?? {}, key))),
        button: fn(st.button, (f) => (s) => f(sub(s, key))),
        next:
          typeof st.next === 'function'
            ? (s) => mapNext(st.next(sub(s, key)))
            : st.next != null
              ? mapNext(st.next)
              : j === own.length - 1
                ? after
                : undefined,
        secondary: fn(st.secondary, (f) => (s) => {
          const sec = f(sub(s, key));
          return sec && typeof sec.action === 'function' ? { ...sec, action: (state) => sec.action(sub(state, key)) } : sec;
        }),
      };
      if (st.secondary && typeof st.secondary === 'object' && typeof st.secondary.action === 'function') {
        step.secondary = { ...st.secondary, action: (state) => st.secondary.action(sub(state, key)) };
      }
      if (st.run) {
        step.run = (ctx) =>
          st.run({
            ...ctx,
            state: sub(ctx.state, key),
            history: hist(ctx.state, key),
            records: ctx.recordsFor(test.id),
          });
      }
      steps.push(step);
    });
  });

  const partResults = (state) =>
    parts.map(({ key, test }) => ({ key, test, last: state[key]?.last, view: state[key]?.last ? test.renderResult(state[key], hist(state, key)) : null }));

  // a part's download buttons call that part's actions with its own state
  const actions = {};
  for (const { key, test } of parts) {
    for (const [name, act] of Object.entries(test.actions ?? {})) actions[`${key}:${name}`] = (state) => act(sub(state, key), hist(state, key));
  }
  const keyActions = (html, key) => html.replace(/data-action="([^"]+)"/g, `data-action="${key}:$1"`);

  function renderResult(state) {
    const results = partResults(state).filter((r) => r.last);
    if (!results.length) return '';
    const verdicts = results.map((r) => r.last.verdict);
    const overall = verdicts.reduce((a, v) => (RANK[v.tone] > RANK[a.tone] ? v : a));
    const hero = `
      <div class="result-hero">
        <div class="result-label">${escHtml(titleCase(name))}</div>
        <div class="verdict verdict-${overall.tone}" style="font-size:1.6em">${escHtml(overall.label)}</div>
        ${results.map((r) => `<div class="result-sub"><b>${escHtml(titleCase(r.test.name))}:</b> ${escHtml(r.last.verdict.label)}</div>`).join('')}
      </div>`;
    const details = results
      .map((r) => `<h3>${escHtml(titleCase(r.test.name))}</h3>${keyActions(r.view.hero, r.key)}${keyActions(r.view.details, r.key)}`)
      .join('');
    return { hero, details };
  }

  steps.push({
    id: 'result',
    title: `Result — ${name}`,
    result: true,
    action: (s) => resultAction?.(Object.fromEntries(parts.map(({ key }) => [key, s[key] ?? {}]))) ?? '',
    button: 'Test Another',
    next: restart ?? steps[0].id,
    clearFields: ['cableId'],
    secondary: { label: 'Finish', title: 'Turn the TG and Normalize off and hand the analyzer back', action: 'finish' },
  });

  return { id, group, name, summary, suite: true, gear, renderResult, actions, steps };
}
