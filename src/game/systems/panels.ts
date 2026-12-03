/**
 * In-game panels. They render the same portfolio content as the page —
 * nothing here exists only inside the game.
 */
import { profile, projects, journey, skillTree, arsenal, projectsUsingSkill, projectsUsingItem } from '../../content/index.ts';
import type { Project } from '../../content/index.ts';
import { art, iconIndex } from '../../generated/art.ts';
import type { PanelRequest } from '../world/types.ts';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const icon = (name: string) => `<svg class="px-icon" viewBox="0 0 16 16" aria-hidden="true"><use href="#px-${name}"></use></svg>`;
const ext = (href: string, label: string, iconName: string, primary = false) =>
  `<a class="btn btn--sm${primary ? ' btn--primary' : ''}" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${icon(iconName)} ${esc(label)}<span class="sr-only"> (opens in a new tab)</span></a>`;
const toPortfolio = (hash: string, label: string) =>
  `<button type="button" class="btn btn--sm btn--ghost" data-portfolio="${hash}">${esc(label)} ${icon('arrow')}</button>`;
const itemIcon = (key: string, size = 3) =>
  `<span class="g-item-icon" style="--i:${iconIndex[key] ?? 0};--s:${size}px;--items:${art.items.w / 16}" aria-hidden="true"></span>`;

function head(kicker: string, title: string, id: string): string {
  return `<p class="kicker">${esc(kicker)}</p><h2 class="g-panel-title" id="${id}">${esc(title)}</h2>`;
}

function about(): string {
  const stats: Array<[string, string]> = [
    ['Class', `${profile.title} — ${profile.focus.join(', ')}`],
    ['Current quest', `${profile.current.role} at ${profile.current.org}`],
    ['Home', profile.location],
    ['Tongues', profile.languages.join(' · ')],
  ];
  return `${head('The Hall of Memories', profile.name, 'g-panel-h')}
  <div class="g-about">
    <img src="${profile.portrait.src}" alt="${esc(profile.portrait.alt)}" width="${profile.portrait.width}" height="${profile.portrait.height}" loading="lazy" />
    <div class="g-stack">
      ${profile.bio.map((p) => `<p>${esc(p)}</p>`).join('')}
      <dl class="g-stats">${stats.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      <h3 class="g-h">Active objectives</h3>
      <ul class="g-bullets">${profile.objectives.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>
    </div>
  </div>
  <div class="g-actions">${profile.cv ? `<a class="btn btn--sm" href="${profile.cv}" download>${icon('scroll')} Download CV</a>` : ''}${toPortfolio('#about', 'Open in portfolio')}</div>`;
}

function deed(id: string): string {
  const j = journey.find((e) => e.id === id);
  if (!j) return '';
  return `${head(j.kind === 'achievement' ? 'A deed remembered' : 'A seal of learning', j.title, 'g-panel-h')}
  <p class="g-meta">${esc(j.org)} · ${esc(j.period)}</p>
  ${j.meta ? `<p class="g-faint">${esc(j.meta)}</p>` : ''}
  ${j.description ? `<p>${esc(j.description)}</p>` : ''}
  <div class="g-actions">${j.project ? `<button type="button" class="btn btn--sm btn--primary" data-quest="${esc(j.project)}">Read the quest report</button>` : ''}${toPortfolio('#journey', 'See the journey')}</div>`;
}

function skills(branchId: string): string {
  const b = skillTree.find((x) => x.id === branchId);
  if (!b) return '';
  return `<div class="g-branch-head">${itemIcon(`branch:${b.id}`, 4)}<div>${head(`Tome of ${b.lore}`, b.name, 'g-panel-h')}</div></div>
  <ul class="g-skills" role="list">
    ${b.skills
      .map((s) => {
        const used = projectsUsingSkill(s.id);
        return `<li><h3>${esc(s.name)}</h3><p>${esc(s.note)}</p>${
          used.length
            ? `<p class="g-used">Used in: ${used.map((p) => `<button type="button" class="link-btn" data-quest="${p.id}">${esc(short(p))}</button>`).join(', ')}</p>`
            : ''
        }</li>`;
      })
      .join('')}
  </ul>
  <div class="g-actions">${toPortfolio('#skills', 'See the disciplines')}</div>`;
}

const short = (p: Project) => p.title.split(' — ')[0];

function questDetail(p: Project): string {
  return `<div class="g-quest-detail">
    <img src="${p.image.src}" alt="${esc(p.image.alt)}" width="${p.image.width}" height="${p.image.height}" loading="lazy" />
    <div class="g-stack">
      <p class="g-meta">${esc(p.year)} · ${esc(p.category)}${p.badge ? ` · <strong class="g-badge">${esc(p.badge)}</strong>` : ''}</p>
      <p>${esc(p.description)}</p>
      ${p.contributions ? `<h4 class="g-h">My contributions</h4><ul class="g-bullets">${p.contributions.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
      ${p.features ? `<h4 class="g-h">Key features</h4><ul class="g-bullets">${p.features.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
      ${p.challenges ? `<h4 class="g-h">Challenges</h4><ul class="g-bullets">${p.challenges.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
      <ul class="tags" role="list">${p.tech.map((t) => `<li class="tag">${esc(t)}</li>`).join('')}</ul>
      <div class="g-actions">
        ${p.links.github ? ext(p.links.github, 'GitHub', 'code') : ''}
        ${p.links.live ? ext(p.links.live, 'Live site', 'external', true) : ''}
        ${p.links.demo ? ext(p.links.demo, 'Live demo', 'external') : ''}
      </div>
    </div>
  </div>`;
}

function quests(focus?: string): string {
  const all: readonly Project[] = projects;
  return `${head('The Guild Hall', 'Quest board', 'g-panel-h')}
  <p class="g-faint">${all.length} quests pinned to the board. Open one to read the report.</p>
  <div class="g-quests">
    ${all
      .map(
        (p, i) => `<details class="g-quest"${p.id === focus ? ' open' : ''} data-quest-id="${p.id}">
          <summary><span class="g-quest-n">${i + 1}</span><span><strong>${esc(short(p))}</strong><small>${esc(p.summary)}</small></span></summary>
          ${questDetail(p)}
        </details>`,
      )
      .join('')}
  </div>
  <div class="g-actions">${toPortfolio('#projects', 'Open the quest archive')}</div>`;
}

function journeyEntry(id: string): string {
  const j = journey.find((e) => e.id === id);
  if (!j) return '';
  return `${head(`Milestone · ${j.period}`, j.title, 'g-panel-h')}
  <p class="g-meta">${j.logo ? `<img class="g-logo" src="${j.logo}" alt="" width="20" height="20" />` : ''}${esc(j.org)}</p>
  ${j.place ? `<p class="g-faint">${esc(j.place)}</p>` : ''}
  ${j.meta ? `<p class="g-faint">${esc(j.meta)}</p>` : ''}
  ${j.description ? `<p>${esc(j.description)}</p>` : ''}
  ${
    j.roles
      ? `<ol class="g-roles" role="list">${j.roles
          .map(
            (r) =>
              `<li><h3>${esc(r.title)}</h3><p class="g-faint">${esc(r.period)}</p>${r.description ? `<p>${esc(r.description)}</p>` : ''}${r.skills ? `<p class="g-faint">Skills: ${esc(r.skills)}</p>` : ''}</li>`,
          )
          .join('')}</ol>`
      : ''
  }
  <div class="g-actions">${toPortfolio('#journey', 'See the whole journey')}</div>`;
}

function arsenalPanel(): string {
  return `${head('The Blacksmith', 'Arsenal', 'g-panel-h')}
  <div class="g-arsenal">
    <ul class="g-slots" role="list">
      ${arsenal
        .map(
          (a, i) =>
            `<li><button type="button" class="g-slot" data-item="${a.id}" aria-pressed="${i === 0}">${itemIcon(`item:${a.id}`, 3)}<span>${esc(a.name)}</span></button></li>`,
        )
        .join('')}
    </ul>
    <div class="g-inspect" data-inspect aria-live="polite">${itemDetail(arsenal[0].id)}</div>
  </div>
  <div class="g-actions">${toPortfolio('#arsenal', 'Open the arsenal')}</div>`;
}

export function itemDetail(id: string): string {
  const a = arsenal.find((x) => x.id === id);
  if (!a) return '';
  const used = projectsUsingItem(a.match);
  return `<div class="g-inspect-head">${itemIcon(`item:${a.id}`, 5)}<div><p class="kicker">${esc(a.kind)}</p><h3>${esc(a.name)}</h3></div></div>
  <p>${esc(a.description)}</p>
  ${used.length ? `<p class="g-used">Used in: ${used.map((p) => `<button type="button" class="link-btn" data-quest="${p.id}">${esc(short(p))}</button>`).join(', ')}</p>` : ''}`;
}

function contact(): string {
  return `${head('The Bonfire', "Let's talk", 'g-panel-h')}
  <p>You rest by the fire. Whether it is a role, a project or a question — send word.</p>
  <a class="g-mail" href="mailto:${esc(profile.email)}">${esc(profile.email)}</a>
  <div class="g-actions">
    ${profile.phone ? `<a class="btn btn--sm" href="${profile.phone.href}">${icon('phone')} ${esc(profile.phone.display)}</a>` : ''}
    ${profile.socials.map((s) => ext(s.href, s.label, s.icon === 'github' ? 'code' : 'linkedin')).join('')}
    ${profile.cv ? `<a class="btn btn--sm btn--primary" href="${profile.cv}" download>${icon('scroll')} Download CV</a>` : ''}
  </div>
  <div class="g-actions">${toPortfolio('#contact', 'Go to the bonfire')}</div>`;
}

function loot(id: string): string {
  if (id === 'cv')
    return `${head('Treasure', 'The Scroll of Deeds', 'g-panel-h')}
    <p>Inside the chest lies a rolled scroll, sealed in red wax: Yones's CV.</p>
    <div class="g-actions">${profile.cv ? `<a class="btn btn--sm btn--primary" href="${profile.cv}" download>${icon('scroll')} Download CV (PDF)</a>` : ''}</div>`;
  return `${head('A hidden stash', 'Behind the wall', 'g-panel-h')}
  <p>A dusty note, folded twice: <em>“Whoever finds this — you explore the way a good developer debugs: by checking behind every wall.”</em></p>`;
}

export function renderPanel(req: PanelRequest): string {
  switch (req.kind) {
    case 'about':
      return about();
    case 'deed':
      return deed(req.id);
    case 'skills':
      return skills(req.branch);
    case 'quests':
      return quests(req.focus);
    case 'journey':
      return journeyEntry(req.id);
    case 'arsenal':
      return arsenalPanel();
    case 'contact':
      return contact();
    case 'loot':
      return loot(req.id);
  }
}

export function renderMap(
  landmarks: Array<{ label: string; spawn: string; area?: string }>,
  rooms: Array<{ label: string; area: string; spawn?: string }>,
): string {
  return `${head('Map of Feilheim', 'Where to?', 'g-panel-h')}
  <p class="g-faint">Fast travel to any place you like. Nothing is locked.</p>
  <div class="g-travel">
    ${landmarks.map((l) => `<button type="button" class="btn btn--sm" data-travel="${l.area ?? 'kingdom'}:${l.spawn}">${esc(l.label)}</button>`).join('')}
    ${rooms.map((r) => `<button type="button" class="btn btn--sm btn--ember" data-travel="${r.area}:${r.spawn ?? 'entry'}">${esc(r.label)}</button>`).join('')}
  </div>
  <div class="g-actions"><button type="button" class="btn btn--sm btn--ghost" data-exit>Return to the portfolio</button></div>`;
}

export function renderHelp(touch: boolean): string {
  const rows = touch
    ? [
        ['◀ ▶', 'Walk'],
        ['Jump', 'Jump'],
        ['Strike', 'Swing your blade'],
        ['Dash', 'Dash, also in mid-air — attacks pass through you while dashing'],
        ['Act', 'Talk, read, open, enter, rest'],
      ]
    : [
        ['A / D or ← / →', 'Walk'],
        ['Space, Z or K', 'Jump (W / ↑ also jumps when nothing is nearby)'],
        ['J or X', 'Strike with your blade'],
        ['L, C or Shift', 'Dash, also in mid-air — attacks pass through you while dashing'],
        ['E, Enter or ↑', 'Talk, read, open, enter, rest'],
        ['M', 'Map and fast travel'],
        ['H', 'This help'],
        ['Esc', 'Close a panel, or return to the portfolio'],
      ];
  return `${head('How to play', 'Controls', 'g-panel-h')}
  <dl class="g-keys">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
  <p class="g-faint">Everything here is also in the regular portfolio — the game is just another way to read it.</p>
  <p class="g-faint">The Hollow Crypt beneath the mausoleum is an optional challenge with enemies, traps and relics. Nothing about Yones is hidden there, and you can leave at any time.</p>`;
}
