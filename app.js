let rawData = null;
let cy = null;
let currentNetwork = 'birlesik';
let currentLayout = 'preset';
let selectedNodeId = null;
let suggestions = null;
let hubRemoved = false;
const HUB = 'Anıl Piyancı';

const COMMUNITY_COLORS = [
  '#38bdf8', '#f472b6', '#a78bfa', '#34d399',
  '#fbbf24', '#fb7185', '#60a5fa', '#2dd4bf', '#c084fc'
];

async function init() {
  const res = await fetch('data.json');
  rawData = await res.json();
  // Oneri dosyasi yuklenemezse ag yine de calissin
  suggestions = await fetch('oneriler.json').then(r => (r.ok ? r.json() : null)).catch(() => null);

  populateSearchAndCommunities();
  renderTriads();
  renderGlobalAndTop10();
  buildGraph(currentNetwork);
  bindEvents();
}

function populateSearchAndCommunities() {
  const datalist = document.getElementById('artistList');
  const commSelect = document.getElementById('communityFilter');
  const nodes = rawData.birlesik.nodes;

  const communities = new Set();
  nodes
    .slice()
    .sort((a, b) => a.label.localeCompare(b.label, 'tr'))
    .forEach(n => {
      const opt = document.createElement('option');
      opt.value = n.label;
      datalist.appendChild(opt);
      if (n.topluluk !== undefined) communities.add(n.topluluk);
    });

  Array.from(communities).sort((a, b) => a - b).forEach(c => {
    const opt = document.createElement('option');
    opt.value = String(c);
    opt.textContent = `Topluluk ${c}`;
    commSelect.appendChild(opt);
  });
}

function renderTriads() {
  const container = document.getElementById('triadStats');
  container.innerHTML = '';
  (rawData.ozet.triads || []).forEach(t => {
    const div = document.createElement('div');
    div.className = 'triad-item';
    div.innerHTML = `<span><strong>${t.uclu}</strong> (${t.denge})</span><strong>${t.sayi}</strong>`;
    container.appendChild(div);
  });
}

function renderGlobalAndTop10() {
  const gContainer = document.getElementById('globalStats');
  gContainer.innerHTML = '';
  const duetGlobal = (rawData.ozet.global || [])[0];
  if (duetGlobal) {
    const items = [
      ['Yoğunluk', duetGlobal.yogunluk],
      ['Dev Bileşen', `${duetGlobal.dev_bilesen} / ${duetGlobal.dugum}`],
      ['Çap (Diameter)', duetGlobal.cap_dev_bilesen],
      ['Ort. Yol Uzunluğu', duetGlobal.ort_yol_dev_bilesen],
      ['Ort. Kümelenme', duetGlobal.ort_kumelenme],
      ['Ort. Derece', duetGlobal.ort_derece]
    ];
    items.forEach(([k, v]) => {
      const div = document.createElement('div');
      div.className = 'triad-item';
      div.innerHTML = `<span>${k}</span><strong>${v}</strong>`;
      gContainer.appendChild(div);
    });
  }

  const topList = document.getElementById('topPageRank');
  topList.innerHTML = '';
  const sorted = rawData.birlesik.nodes
    .slice()
    .sort((a, b) => (b.pagerank || 0) - (a.pagerank || 0))
    .slice(0, 10);

  sorted.forEach((n, idx) => {
    const li = document.createElement('li');
    li.innerHTML = `<span>${idx + 1}. ${n.label}</span><strong>${(n.pagerank || 0).toFixed(4)}</strong>`;
    li.onclick = () => {
      selectArtist(n.id);
      const node = cy.getElementById(n.id);
      if (node && !node.empty()) cy.animate({ center: { eles: node }, zoom: 1.8, duration: 350 });
    };
    topList.appendChild(li);
  });
}

function buildGraph(netKey) {
  const net = rawData[netKey];
  const elements = [];

  net.nodes.forEach(n => {
    const commColor = COMMUNITY_COLORS[(n.topluluk || 0) % COMMUNITY_COLORS.length];
    elements.push({
      group: 'nodes',
      data: {
        ...n,
        nodeColor: n.tur === 'pop' ? '#f472b6' : commColor,
        nodeSize: Math.max(14, Math.min(48, (n.size || 10) * 1.4))
      },
      // Gephi koordinatlari cok genis: sikistirmazsak dugumler gorunmeyecek kadar kuculuyor
      position: { x: (n.x || 0) * 0.25, y: (n.y || 0) * 0.25 }
    });
  });

  net.edges.forEach(e => {
    const sign = String(e.sign ?? (netKey === 'diss' ? '-1' : '1'));
    elements.push({
      group: 'edges',
      data: {
        ...e,
        sign,
        edgeColor: sign === '-1' ? '#ef4444' : '#22c55e'
      }
    });
  });

  if (cy) cy.destroy();

  cy = cytoscape({
    container: document.getElementById('cy'),
    elements,
    style: [
      {
        selector: 'node',
        style: {
          'background-color': 'data(nodeColor)',
          'width': 'data(nodeSize)',
          'height': 'data(nodeSize)',
          'label': 'data(label)',
          'color': '#e2e8f0',
          'font-size': '10px',
          'text-valign': 'bottom',
          'text-margin-y': 4,
          'text-outline-color': '#0b0f19',
          'text-outline-width': 2,
          'border-width': 1.5,
          'border-color': '#0b0f19'
        }
      },
      {
        selector: 'node:selected',
        style: {
          'border-width': 3,
          'border-color': '#fbbf24',
          'font-size': '13px',
          'font-weight': 'bold'
        }
      },
      {
        selector: 'edge',
        style: {
          'width': 'mapData(weight, 1, 10, 1.2, 4.5)',
          'line-color': 'data(edgeColor)',
          'target-arrow-color': 'data(edgeColor)',
          'target-arrow-shape': netKey === 'duet' ? 'none' : 'triangle',
          'curve-style': 'bezier',
          'opacity': 0.55
        }
      },
      {
        selector: 'edge[sign = "-1"]',
        style: {
          'width': 2.5,
          'opacity': 0.9,
          'line-style': 'dashed'
        }
      },
      { selector: '.dim', style: { 'opacity': 0.08 } },
      {
        selector: 'node.path',
        style: { 'opacity': 1, 'border-width': 4, 'border-color': '#fbbf24', 'font-size': '14px', 'font-weight': 'bold' }
      },
      {
        selector: 'edge.path',
        style: { 'opacity': 1, 'width': 6, 'line-color': '#fbbf24', 'target-arrow-color': '#fbbf24', 'line-style': 'solid' }
      },
      {
        selector: '.hidden-el',
        style: { 'display': 'none' }
      }
    ],
    layout: { name: currentLayout, fit: true, padding: 30 }
  });

  cy.on('tap', 'node', evt => {
    selectArtist(evt.target.id());
  });

  cy.on('tap', evt => {
    if (evt.target === cy) {
      selectedNodeId = null;
      document.getElementById('suggestCard').classList.add('hidden');
      document.getElementById('inspectorBody').classList.add('hidden');
      document.getElementById('inspectorEmpty').classList.remove('hidden');
      if (document.getElementById('egoMode').value !== 'off') {
        document.getElementById('egoMode').value = 'off';
        applyFilters();
      }
    }
  });

  applyFilters();
}

function renderSuggestions(id) {
  const card = document.getElementById('suggestCard');
  const data = suggestions && suggestions.sanatcilar[id];
  card.classList.toggle('hidden', !data);
  if (!data) return;

  document.getElementById('sugName').textContent = id;
  fillSuggestList('sugDuet', data.duet, x => ({
    detail: `${x.ortak} ortak düet arkadaşı${x.diss ? ' · aralarında diss var' : ''}`,
    score: x.puan.toFixed(2)
  }), 'Yeterli ortak düet arkadaşı yok; öneri üretilemiyor.');
  fillSuggestList('sugDiss', data.diss, x => ({
    detail: x.cevap ? 'Ona diss atmış, henüz karşılık yok' : `Diss ilişkisindeki ${x.uzerinden.join(', ')} ile düeti var (zayıf işaret)`,
    score: ''
  }), 'Ağda bu sanatçıya ait yeterli diss kaydı yok; tahmin üretilemiyor.');

  const t = suggestions.diss_sinama;
  document.getElementById('sugNote').textContent =
    `Düet: Adamic-Adar puanı. Diss: karşılıklılık ve denge teorisi; ${t.toplam} diss kaydının ${t.bulunan} tanesi ` +
    'gizlendiğinde ilk 10 sırada geri bulundu. Bu sıralamalar ağ yapısından çıkar, kesin tahmin ya da gerçek bir niyet bilgisi değildir.';
}

function fillSuggestList(listId, items, describe, emptyText) {
  const list = document.getElementById(listId);
  list.innerHTML = '';
  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'suggest-empty';
    li.textContent = emptyText;
    list.appendChild(li);
    return;
  }
  items.forEach((x, i) => {
    const { detail, score } = describe(x);
    const li = document.createElement('li');
    li.innerHTML = `<span><strong>${i + 1}. ${x.ad}</strong><small>${detail}</small></span><span>${score}</span>`;
    li.onclick = () => {
      selectArtist(x.ad);
      cy.animate({ center: { eles: cy.getElementById(x.ad) }, duration: 300 });
    };
    list.appendChild(li);
  });
}

function selectArtist(id) {
  selectedNodeId = id;
  const node = cy.getElementById(id);
  if (!node || node.empty()) return;

  cy.nodes().unselect();
  node.select();
  renderSuggestions(id);

  const d = node.data();
  document.getElementById('inspectorEmpty').classList.add('hidden');
  document.getElementById('inspectorBody').classList.remove('hidden');

  document.getElementById('insName').textContent = d.label;
  document.getElementById('insGenre').textContent = d.tur || '-';
  document.getElementById('insDegree').textContent = d.derece ?? '-';
  document.getElementById('insPageRank').textContent = d.pagerank !== undefined ? d.pagerank.toFixed(4) : '-';
  document.getElementById('insComm').textContent = d.topluluk !== undefined ? `T-${d.topluluk}` : '-';
  document.getElementById('insNet').textContent = d.net_derece ?? '-';
  document.getElementById('insDissOut').textContent = d.diss_out ?? 0;
  document.getElementById('insDissIn').textContent = d.diss_in ?? 0;
  document.getElementById('insBetw').textContent = d.arasindalik !== undefined ? d.arasindalik.toFixed(4) : '-';
  document.getElementById('insClust').textContent = d.kumelenme !== undefined ? d.kumelenme.toFixed(3) : '-';

  const neighbors = node.connectedEdges().filter(e => !e.hasClass('hidden-el'));
  const list = document.getElementById('insNeighbors');
  list.innerHTML = '';
  const seen = new Set();

  neighbors.forEach(e => {
    const other = e.source().id() === id ? e.target() : e.source();
    const key = `${other.id()}-${e.data('sign')}`;
    if (seen.has(key)) return;
    seen.add(key);

    const li = document.createElement('li');
    const isDiss = e.data('sign') === '-1';
    li.innerHTML = `<span>${other.data('label')}</span><span class="${isDiss ? 'neg-text' : 'pos-text'}">${isDiss ? 'Diss (−)' : 'Düet (+)'}</span>`;
    li.onclick = () => {
      selectArtist(other.id());
      cy.animate({ center: { eles: other }, duration: 300 });
    };
    list.appendChild(li);
  });

  document.getElementById('insNeighborCount').textContent = seen.size;
  if (document.getElementById('egoMode').value !== 'off') applyFilters();
}

function applyFilters() {
  if (!cy) return;
  const genre = document.getElementById('genreFilter').value;
  const comm = document.getElementById('communityFilter').value;
  const edgeSign = document.getElementById('edgeSignFilter').value;
  const minDeg = parseInt(document.getElementById('minDegree').value, 10);
  const egoMode = document.getElementById('egoMode').value;
  const hideIso = document.getElementById('hideIsolated').checked;

  let egoSet = null;
  if (egoMode !== 'off' && selectedNodeId) {
    const root = cy.getElementById(selectedNodeId);
    if (!root.empty()) {
      egoSet = root.closedNeighborhood();
      if (egoMode === '2') egoSet = egoSet.closedNeighborhood();
    }
  }

  cy.batch(() => {
    cy.nodes().forEach(n => {
      const d = n.data();
      let show = true;
      if (genre !== 'all' && d.tur !== genre) show = false;
      if (comm !== 'all' && String(d.topluluk) !== comm) show = false;
      if ((d.derece ?? 0) < minDeg) show = false;
      if (egoSet && !egoSet.contains(n)) show = false;
      if (hubRemoved && n.id() === HUB) show = false;
      n.toggleClass('hidden-el', !show);
    });

    cy.edges().forEach(e => {
      const srcVis = !e.source().hasClass('hidden-el');
      const tgtVis = !e.target().hasClass('hidden-el');
      let show = srcVis && tgtVis;
      if (edgeSign !== 'all' && String(e.data('sign')) !== edgeSign) show = false;
      e.toggleClass('hidden-el', !show);
    });

    if (hideIso) {
      cy.nodes().forEach(n => {
        if (!n.hasClass('hidden-el')) {
          const visEdges = n.connectedEdges().filter(e => !e.hasClass('hidden-el'));
          if (visEdges.length === 0) n.addClass('hidden-el');
        }
      });
    }
  });

  const visN = cy.nodes().filter(n => !n.hasClass('hidden-el')).length;
  const visE = cy.edges().filter(e => !e.hasClass('hidden-el'));
  const posE = visE.filter(e => e.data('sign') !== '-1').length;
  const negE = visE.filter(e => e.data('sign') === '-1').length;

  document.getElementById('visNodes').textContent = visN;
  document.getElementById('visEdges').textContent = visE.length;
  document.getElementById('visPos').textContent = posE;
  document.getElementById('visNeg').textContent = negE;
}

function duetAdjacency(without) {
  const adj = new Map();
  rawData.duet.nodes.forEach(n => { if (n.id !== without) adj.set(n.id, new Set()); });
  rawData.duet.edges.forEach(e => {
    if (adj.has(e.source) && adj.has(e.target)) {
      adj.get(e.source).add(e.target);
      adj.get(e.target).add(e.source);
    }
  });
  return adj;
}

// Genislik oncelikli arama: baslangictan ulasilan her sanatcinin bir onceki duragi
function bfs(adj, start) {
  const prev = new Map([[start, null]]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    adj.get(queue[i]).forEach(next => {
      if (!prev.has(next)) { prev.set(next, queue[i]); queue.push(next); }
    });
  }
  return prev;
}

function networkStats(without) {
  const adj = duetAdjacency(without);
  let edges = 0, isolated = 0, parts = 0, giant = [];
  const seen = new Set();
  adj.forEach((nbrs, id) => {
    edges += nbrs.size;
    if (!nbrs.size) isolated++;
    if (seen.has(id)) return;
    const comp = [...bfs(adj, id).keys()];
    comp.forEach(x => seen.add(x));
    parts++;
    if (comp.length > giant.length) giant = comp;
  });
  let total = 0, pairs = 0;
  giant.forEach(start => {
    const prev = bfs(adj, start);
    prev.forEach((_, end) => {
      for (let x = end; x !== start; x = prev.get(x)) total++;
      if (end !== start) pairs++;
    });
  });
  return { edges: edges / 2, parts, isolated, giant: giant.length, avg: total / pairs };
}

function clearPath() {
  cy.elements().removeClass('dim path');
}

function showPath() {
  const result = document.getElementById('pathResult');
  const norm = s => s.trim().toLocaleLowerCase('tr');
  const find = input => rawData.duet.nodes.find(n => norm(n.label) === norm(document.getElementById(input).value));
  const a = find('pathFrom'), b = find('pathTo');
  clearPath();
  if (!a || !b || a.id === b.id) {
    result.textContent = 'Listeden iki farklı sanatçı seçin.';
    return;
  }
  const without = hubRemoved ? HUB : null;
  const adj = duetAdjacency(without);
  const prev = adj.has(a.id) ? bfs(adj, a.id) : new Map();
  if (!adj.has(b.id) || !prev.has(b.id)) {
    result.textContent = `${a.label} ile ${b.label} arasında düet bağlantıları üzerinden yol yok.`;
    return;
  }
  const path = [];
  for (let x = b.id; x !== null; x = prev.get(x)) path.unshift(x);
  result.textContent = `${path.length - 1} adım: ${path.join(' → ')}`;

  // Gizlenmis dugum kalmasin diye filtreleri sifirla
  if (currentNetwork === 'diss') document.querySelector('.tab-btn[data-network="birlesik"]').click();
  ['genreFilter', 'communityFilter', 'edgeSignFilter'].forEach(id => { document.getElementById(id).value = 'all'; });
  document.getElementById('egoMode').value = 'off';
  document.getElementById('minDegree').value = 0;
  document.getElementById('minDegreeVal').textContent = '0';
  document.getElementById('hideIsolated').checked = false;
  applyFilters();

  cy.elements().addClass('dim');
  let shown = cy.collection();
  path.forEach((id, i) => {
    let step = cy.getElementById(id);
    if (i) step = step.union(cy.getElementById(path[i - 1]).edgesWith(cy.getElementById(id)).filter('[sign != "-1"]'));
    shown = shown.union(step);
  });
  shown.removeClass('dim').addClass('path');
  cy.animate({ fit: { eles: shown, padding: 80 }, duration: 500 });
}

function toggleHub() {
  hubRemoved = !hubRemoved;
  clearPath();
  document.getElementById('pathResult').textContent = 'Yol yalnız düet bağlantıları üzerinden hesaplanır.';
  document.getElementById('removeHubBtn').textContent = hubRemoved ? 'Anıl Piyancı’yı Geri Ekle' : 'Anıl Piyancı’yı Ağdan Çıkar';
  const box = document.getElementById('hubStats');
  box.classList.toggle('hidden', !hubRemoved);
  if (hubRemoved) {
    const before = networkStats(null), after = networkStats(HUB);
    const rows = [
      ['Düet bağlantısı', before.edges, after.edges],
      ['En büyük bileşen', before.giant, after.giant],
      ['Bileşen sayısı', before.parts, after.parts],
      ['Yalnız sanatçı', before.isolated, after.isolated],
      ['Ort. yol uzunluğu', before.avg.toFixed(2), after.avg.toFixed(2)]
    ];
    box.innerHTML = rows.map(([k, x, y]) => `<div class="triad-item"><span>${k}</span><strong>${x} → ${y}</strong></div>`).join('');
  }
  applyFilters();
}

function bindEvents() {
  document.getElementById('pathBtn').addEventListener('click', showPath);
  document.getElementById('removeHubBtn').addEventListener('click', toggleHub);

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentNetwork = btn.dataset.network;
      buildGraph(currentNetwork);
    });
  });

  document.querySelectorAll('.btn-layout').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.btn-layout').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentLayout = btn.dataset.layout;
      if (currentLayout === 'preset') {
        buildGraph(currentNetwork);
      } else {
        cy.layout({ name: currentLayout, animate: true, padding: 30 }).run();
      }
    });
  });

  ['genreFilter', 'communityFilter', 'edgeSignFilter', 'egoMode', 'hideIsolated'].forEach(id => {
    document.getElementById(id).addEventListener('change', applyFilters);
  });

  document.getElementById('minDegree').addEventListener('input', e => {
    document.getElementById('minDegreeVal').textContent = e.target.value;
    applyFilters();
  });

  document.getElementById('artistSearch').addEventListener('change', e => {
    const val = e.target.value.trim();
    if (!val) return;
    const norm = s => s.toLocaleLowerCase('tr');
    const match = cy.nodes().filter(n => norm(n.data('label')) === norm(val));
    if (!match.empty()) {
      selectArtist(match[0].id());
      cy.animate({ center: { eles: match[0] }, zoom: 1.8, duration: 400 });
    }
  });

  document.getElementById('isolateEgoBtn').addEventListener('click', () => {
    document.getElementById('egoMode').value = '1';
    applyFilters();
    cy.fit(cy.nodes().filter(n => !n.hasClass('hidden-el')), 40);
  });

  document.getElementById('clearFocusBtn').addEventListener('click', () => {
    document.getElementById('artistSearch').value = '';
    document.getElementById('genreFilter').value = 'all';
    document.getElementById('communityFilter').value = 'all';
    document.getElementById('edgeSignFilter').value = 'all';
    document.getElementById('minDegree').value = 0;
    document.getElementById('minDegreeVal').textContent = '0';
    document.getElementById('egoMode').value = 'off';
    document.getElementById('hideIsolated').checked = false;
    selectedNodeId = null;
    document.getElementById('suggestCard').classList.add('hidden');
    cy.nodes().unselect();
    if (hubRemoved) toggleHub();
    clearPath();
    document.getElementById('pathFrom').value = '';
    document.getElementById('pathTo').value = '';
    document.getElementById('pathResult').textContent = 'Yol yalnız düet bağlantıları üzerinden hesaplanır.';
    applyFilters();
    cy.fit(undefined, 30);
  });

  document.getElementById('zoomInBtn').onclick = () => cy.zoom(cy.zoom() * 1.25);
  document.getElementById('zoomOutBtn').onclick = () => cy.zoom(cy.zoom() * 0.8);
  document.getElementById('fitBtn').onclick = () => cy.fit(undefined, 30);
}

init();
