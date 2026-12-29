import gsap from 'gsap';
import {
  ANALYTICS_DATA,
  DATA_MODEL_TABS,
  DEMO_STORAGE_KEY,
  INITIAL_ACTIVITY,
  INITIAL_DEALS,
  INITIAL_TASKS,
  PRICING_TIERS,
  STAGES,
  TRUST_STUDIOS,
  WORKFLOW_STEPS,
} from '../data/workspace.js';

const STAGE_WEIGHTS = {
  Lead: 0.25,
  Proposal: 0.55,
  Active: 0.8,
  Won: 1,
};

const formatEuro = (amount) =>
  `€${Number(amount).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatNowTime = () => {
  const now = new Date();
  return [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
};

export function createRelayUI() {
  const state = {
    activeView: 'pipeline',
    deals: INITIAL_DEALS.map((d) => ({ ...d })),
    tasks: INITIAL_TASKS.map((t) => ({ ...t })),
    stageFilter: 'All',
    searchQuery: '',
    timeframe: '30D',
    workflowSteps: WORKFLOW_STEPS.map((s) => ({ ...s })),
    workflowRunning: false,
    workflowCompleted: [],
    workflowLog: 'Ready · Click "Run test" to trace active nodes.',
    activity: INITIAL_ACTIVITY.map((a) => ({ ...a })),
    activityFilter: 'all',
    activeModelTab: 'objects',
    billing: 'monthly',
    activeViewChips: ['Active', 'Retainer'],
    hygieneAutoMerge: true,
    roleAccess: {
      Partner: 'Full access',
      Lead: 'Edit deals',
      Contractor: 'Tasks only',
    },
    roleStatus: '3 roles scoped',
    cmdkSelectedIndex: 0,
    demoSaved: readDemoState(),
  };

  function readDemoState() {
    try {
      const raw = localStorage.getItem(DEMO_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveDemoState(payload) {
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
    state.demoSaved = payload;
  }

  function clearDemoState() {
    try {
      localStorage.removeItem(DEMO_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    state.demoSaved = null;
  }

  /* ------------------------------------------------------------------------
     Helpers & Stats
     ------------------------------------------------------------------------ */
  function getPipelineTotal() {
    return state.deals.reduce((sum, d) => sum + d.value, 0);
  }

  function getWeightedPipelineTotal() {
    return Math.round(
      state.deals.reduce((sum, d) => sum + d.value * (STAGE_WEIGHTS[d.stage] ?? 0.5), 0)
    );
  }

  function getFilteredDeals() {
    const q = state.searchQuery.trim().toLowerCase();
    return state.deals.filter((d) => {
      const stageMatch = state.stageFilter === 'All' || d.stage === state.stageFilter;
      const queryMatch =
        !q ||
        d.client.toLowerCase().includes(q) ||
        d.project.toLowerCase().includes(q) ||
        d.id.toLowerCase().includes(q) ||
        d.owner.toLowerCase().includes(q);
      return stageMatch && queryMatch;
    });
  }

  function getCompletedTaskCount() {
    return state.tasks.filter((t) => t.done).length;
  }

  function syncDebugHook() {
    window.__RELAY_DEBUG__ = {
      activeView: state.activeView,
      stageFilter: state.stageFilter,
      searchQuery: state.searchQuery,
      dealCount: state.deals.length,
      filteredDealCount: getFilteredDeals().length,
      pipelineTotal: getPipelineTotal(),
      weightedPipeline: getWeightedPipelineTotal(),
      completedTasks: getCompletedTaskCount(),
      timeframe: state.timeframe,
      billing: state.billing,
      activeModelTab: state.activeModelTab,
      activityFilter: state.activityFilter,
      activityCount: state.activity.length,
      demoSaved: state.demoSaved,
      canvasCount: document.querySelectorAll('canvas').length,
    };
  }

  /* ------------------------------------------------------------------------
     Renderers
     ------------------------------------------------------------------------ */
  function renderTrustStrip() {
    const container = document.getElementById('trust-logos');
    if (!container) return;
    container.innerHTML = TRUST_STUDIOS.map(
      (s) => `<span class="trust-mark trust-mark-${s.style}">${escapeHtml(s.name)}</span>`
    ).join('');
  }

  function syncViewChrome() {
    const breadcrumb = document.getElementById('app-breadcrumb-view');
    if (breadcrumb) breadcrumb.textContent = state.activeView;

    document.querySelectorAll('[data-view-tab]').forEach((el) => {
      const isMatch = el.dataset.viewTab === state.activeView;
      el.classList.toggle('is-active', isMatch);
      if (el.getAttribute('role') === 'tab') {
        el.setAttribute('aria-selected', String(isMatch));
      }
    });

    document.querySelectorAll('[data-quick-stage]').forEach((btn) => {
      const isMatch =
        state.activeView === 'pipeline' && btn.dataset.quickStage === state.stageFilter;
      btn.classList.toggle('is-active', isMatch);
    });

    const dealCountEl = document.getElementById('sidebar-deal-count');
    if (dealCountEl) dealCountEl.textContent = String(state.deals.length);

    const taskCountEl = document.getElementById('sidebar-task-count');
    if (taskCountEl) taskCountEl.textContent = `${getCompletedTaskCount()}/${state.tasks.length}`;
  }

  function renderWorkspacePanel() {
    const container = document.getElementById('app-panel-container');
    if (!container) return;

    syncViewChrome();

    if (state.activeView === 'overview') {
      renderOverviewPanel(container);
    } else if (state.activeView === 'tasks') {
      renderTasksPanel(container);
    } else if (state.activeView === 'analytics') {
      renderAnalyticsPanel(container);
    } else {
      renderPipelinePanel(container);
    }

    syncDebugHook();
  }

  function renderOverviewPanel(container) {
    const total = getPipelineTotal();
    const wonValue = state.deals
      .filter((d) => d.stage === 'Won')
      .reduce((sum, d) => sum + d.value, 0);
    const doneTasks = getCompletedTaskCount();

    container.innerHTML = `
      <div class="panel-head">
        <div class="panel-title-wrap">
          <h3 class="panel-title">Studio Overview</h3>
          <span class="panel-meta">Q2 · Live Snapshot</span>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" data-view-tab="pipeline">Open pipeline</button>
      </div>

      <div class="panel-metrics">
        <div class="metric-cell">
          <div class="metric-label">Total pipeline</div>
          <div class="metric-value">${formatEuro(total)}</div>
        </div>
        <div class="metric-cell">
          <div class="metric-label">Closed won</div>
          <div class="metric-value">${formatEuro(wonValue)}<span class="metric-delta">Live</span></div>
        </div>
        <div class="metric-cell">
          <div class="metric-label">Onboarding tasks</div>
          <div class="metric-value">${doneTasks} / ${state.tasks.length}</div>
        </div>
      </div>

      <div class="overview-grid">
        <div class="overview-card">
          <div class="overview-card-head">
            <span class="overview-card-title">Recent Deals</span>
            <button type="button" class="overview-link" data-view-tab="pipeline">View all →</button>
          </div>
          <div>
            ${state.deals
              .slice(0, 4)
              .map(
                (d) => `
                  <div class="overview-row">
                    <div>
                      <div class="client-name">${escapeHtml(d.client)}</div>
                      <div class="client-project">${escapeHtml(d.id)} · ${escapeHtml(d.stage)}</div>
                    </div>
                    <span class="deal-value">${formatEuro(d.value)}</span>
                  </div>
                `
              )
              .join('')}
          </div>
        </div>

        <div class="overview-card">
          <div class="overview-card-head">
            <span class="overview-card-title">Upcoming Deliverables</span>
            <button type="button" class="overview-link" data-view-tab="tasks">Open tasks →</button>
          </div>
          <div>
            ${state.tasks
              .slice(0, 4)
              .map(
                (t) => `
                  <div class="overview-row">
                    <div>
                      <div class="client-name">${escapeHtml(t.client)}</div>
                      <div class="client-project">${escapeHtml(t.due)}</div>
                    </div>
                    <span class="task-tag">${t.done ? 'Done' : escapeHtml(t.tag)}</span>
                  </div>
                `
              )
              .join('')}
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-view-tab]').forEach((btn) => {
      btn.addEventListener('click', () => setActiveView(btn.dataset.viewTab));
    });
  }

  function renderPipelinePanel(container) {
    const filtered = getFilteredDeals();
    const filteredTotal = filtered.reduce((sum, d) => sum + d.value, 0);
    const weightedTotal = getWeightedPipelineTotal();
    const wonValue = state.deals
      .filter((d) => d.stage === 'Won')
      .reduce((sum, d) => sum + d.value, 0);
    const activeCount = state.deals.filter((d) => d.stage === 'Active' || d.stage === 'Proposal').length;

    const filterOptions = ['All', ...STAGES];

    container.innerHTML = `
      <div class="panel-head">
        <div class="panel-title-wrap">
          <h3 class="panel-title">Client Pipeline</h3>
          <span class="panel-meta">${filtered.length} of ${state.deals.length} records</span>
        </div>
        <span class="panel-meta" id="kpi-view-total">View ${formatEuro(filteredTotal)}</span>
      </div>

      <div class="panel-metrics">
        <div class="metric-cell">
          <div class="metric-label">Weighted pipeline</div>
          <div class="metric-value" id="kpi-pipeline-total">${formatEuro(weightedTotal)}</div>
        </div>
        <div class="metric-cell">
          <div class="metric-label">Closed won</div>
          <div class="metric-value" id="kpi-won-total">${formatEuro(wonValue)}</div>
        </div>
        <div class="metric-cell">
          <div class="metric-label">In progress</div>
          <div class="metric-value" id="kpi-active-count">${activeCount} deals</div>
        </div>
      </div>

      <div class="pipeline-toolbar">
        <div class="pipeline-search">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="text"
            id="pipeline-search-input"
            placeholder="Filter clients or ID..."
            value="${escapeHtml(state.searchQuery)}"
            aria-label="Filter pipeline records"
          />
        </div>

        <div class="filter-pills" role="group" aria-label="Filter by stage">
          ${filterOptions
            .map(
              (stage) => `
                <button
                  type="button"
                  class="filter-pill ${state.stageFilter === stage ? 'is-active' : ''}"
                  data-stage-filter="${stage}"
                  aria-pressed="${state.stageFilter === stage}"
                >${stage}</button>
              `
            )
            .join('')}
        </div>
      </div>

      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Client</th>
              <th>Owner</th>
              <th>Stage</th>
              <th>Value</th>
              <th>Updated</th>
            </tr>
          </thead>
          <tbody>
            ${
              filtered.length === 0
                ? `<tr><td colspan="6" class="table-empty">No matching deals found. Clear search or choose another stage.</td></tr>`
                : filtered
                    .map(
                      (deal) => `
                        <tr>
                          <td><span class="deal-id">${escapeHtml(deal.id)}</span></td>
                          <td>
                            <div class="client-cell">
                              <span class="client-badge" aria-hidden="true">${escapeHtml(deal.initials)}</span>
                              <div>
                                <div class="client-name">${escapeHtml(deal.client)}</div>
                                <div class="client-project">${escapeHtml(deal.project)}</div>
                              </div>
                            </div>
                          </td>
                          <td>${escapeHtml(deal.owner)}</td>
                          <td>
                            <button
                              type="button"
                              class="stage-pill stage-${deal.stage.toLowerCase()}"
                              data-cycle-deal="${escapeHtml(deal.id)}"
                              title="Click to cycle stage"
                            >${escapeHtml(deal.stage)}</button>
                          </td>
                          <td><span class="deal-value">${formatEuro(deal.value)}</span></td>
                          <td><span class="mono-dim">${escapeHtml(deal.updated)}</span></td>
                        </tr>
                      `
                    )
                    .join('')
            }
          </tbody>
        </table>
      </div>

      <div class="table-hint">
        <span>Click any stage pill to cycle status and recalculate live totals.</span>
        <span class="mono-dim">Sorted by recent activity</span>
      </div>
    `;

    const searchInput = document.getElementById('pipeline-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        const pos = searchInput.selectionStart;
        renderPipelinePanel(container);
        const restored = document.getElementById('pipeline-search-input');
        if (restored) {
          restored.focus();
          restored.setSelectionRange(pos, pos);
        }
      });
    }

    container.querySelectorAll('[data-stage-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.stageFilter = btn.dataset.stageFilter;
        syncViewChrome();
        renderPipelinePanel(container);
        syncDebugHook();
      });
    });

    container.querySelectorAll('[data-cycle-deal]').forEach((btn) => {
      btn.addEventListener('click', () => cycleDealStage(btn.dataset.cycleDeal));
    });
  }

  function renderTasksPanel(container) {
    const done = getCompletedTaskCount();
    const total = state.tasks.length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;

    container.innerHTML = `
      <div class="panel-head">
        <div class="panel-title-wrap">
          <h3 class="panel-title">Onboarding &amp; Delivery Tasks</h3>
          <span class="panel-meta" id="tasks-counter">${done} / ${total} completed</span>
        </div>
        <span class="panel-meta">${pct}% done</span>
      </div>

      <div class="tasks-progress-track" aria-label="Task completion progress">
        <div class="tasks-progress-fill" style="width: ${pct}%"></div>
      </div>

      <div class="task-list">
        ${state.tasks
          .map(
            (task) => `
              <label class="task-row ${task.done ? 'is-done' : ''}">
                <input
                  type="checkbox"
                  class="task-check"
                  data-toggle-task="${escapeHtml(task.id)}"
                  ${task.done ? 'checked' : ''}
                />
                <span class="task-main">
                  <span class="task-title">${escapeHtml(task.title)}</span>
                  <span class="task-sub" style="display:block">${escapeHtml(task.id)} · ${escapeHtml(task.client)}</span>
                </span>
                <span class="task-tag">${escapeHtml(task.tag)}</span>
                <span class="task-due">${escapeHtml(task.due)}</span>
              </label>
            `
          )
          .join('')}
      </div>
    `;

    container.querySelectorAll('[data-toggle-task]').forEach((input) => {
      input.addEventListener('change', () => toggleTask(input.dataset.toggleTask));
    });
  }

  function buildAnalyticsSvg(points) {
    const W = 620;
    const H = 196;
    const padL = 16;
    const padR = 16;
    const padT = 18;
    const padB = 30;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const maxRev = Math.max(...points.map((p) => p.revenue)) * 1.15;
    const stepX = points.length > 1 ? innerW / (points.length - 1) : innerW;
    const barW = Math.min(28, innerW / (points.length * 2.4));

    const coords = points.map((p, idx) => {
      const x = padL + idx * stepX;
      const y = padT + innerH - (p.revenue / maxRev) * innerH;
      const barH = (p.deals / 100) * (innerH * 0.48);
      return { ...p, x, y, barH };
    });

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;

    const gridLines = [0, 0.33, 0.66, 1]
      .map((ratio) => {
        const gy = (padT + innerH * ratio).toFixed(1);
        return `<line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" stroke="#E6E8EC" stroke-width="1" />`;
      })
      .join('');

    const bars = coords
      .map(
        (c) =>
          `<rect x="${(c.x - barW / 2).toFixed(1)}" y="${(padT + innerH - c.barH).toFixed(1)}" width="${barW.toFixed(1)}" height="${c.barH.toFixed(1)}" rx="3" fill="#EEF4FF" stroke="#CBD5E1" stroke-width="0.75" />`
      )
      .join('');

    const dots = coords
      .map(
        (c) =>
          `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3.2" fill="#FFFFFF" stroke="#266DF0" stroke-width="2" />`
      )
      .join('');

    const labels = coords
      .map(
        (c) =>
          `<text x="${c.x.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="10" fill="#8A909E">${escapeHtml(c.label)}</text>`
      )
      .join('');

    return `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Revenue and deal velocity chart">
        <defs>
          <linearGradient id="relayAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#266DF0" stop-opacity="0.16" />
            <stop offset="100%" stop-color="#266DF0" stop-opacity="0.0" />
          </linearGradient>
        </defs>
        ${gridLines}
        ${bars}
        <path d="${areaPath}" fill="url(#relayAreaGrad)" />
        <path d="${linePath}" fill="none" stroke="#266DF0" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
        ${dots}
        ${labels}
      </svg>
    `;
  }

  function renderAnalyticsPanel(container) {
    const data = ANALYTICS_DATA[state.timeframe];

    container.innerHTML = `
      <div class="panel-head">
        <div class="panel-title-wrap">
          <h3 class="panel-title">Revenue &amp; Velocity</h3>
          <span class="panel-meta">${escapeHtml(data.label)}</span>
        </div>
        <div class="segmented-control" role="tablist" aria-label="Chart timeframe">
          ${['7D', '30D', '90D']
            .map(
              (tf) => `
                <button
                  type="button"
                  class="seg-btn ${state.timeframe === tf ? 'is-active' : ''}"
                  data-timeframe="${tf}"
                  role="tab"
                  aria-selected="${state.timeframe === tf}"
                >${tf}</button>
              `
            )
            .join('')}
        </div>
      </div>

      <div class="panel-metrics">
        <div class="metric-cell">
          <div class="metric-label">Recognized revenue</div>
          <div class="metric-value">${formatEuro(data.revenue)}<span class="metric-delta">${escapeHtml(data.revenueDelta)}</span></div>
        </div>
        <div class="metric-cell">
          <div class="metric-label">Proposal conversion</div>
          <div class="metric-value">${escapeHtml(data.conversion)}<span class="metric-delta">${escapeHtml(data.conversionDelta)}</span></div>
        </div>
        <div class="metric-cell">
          <div class="metric-label">Median cycle time</div>
          <div class="metric-value">${escapeHtml(data.cycleDays)}<span class="metric-delta">${escapeHtml(data.cycleDelta)}</span></div>
        </div>
      </div>

      <div class="chart-card">
        <div class="chart-head">
          <span class="chart-label">Pipeline value trend &amp; activity volume</span>
          <span class="mono-dim">${escapeHtml(state.timeframe)} window</span>
        </div>
        ${buildAnalyticsSvg(data.points)}
      </div>
    `;

    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const bars = container.querySelectorAll('.chart-svg rect');
      const marks = container.querySelectorAll('.chart-svg path, .chart-svg circle');
      if (bars.length) {
        gsap.fromTo(
          bars,
          { scaleY: 0, transformOrigin: 'bottom center' },
          { scaleY: 1, duration: 0.34, stagger: 0.025, ease: 'power2.out', clearProps: 'transform' }
        );
      }
      if (marks.length) {
        gsap.fromTo(
          marks,
          { opacity: 0 },
          { opacity: 1, duration: 0.3, ease: 'power2.out', clearProps: 'opacity' }
        );
      }
    }

    container.querySelectorAll('[data-timeframe]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.timeframe = btn.dataset.timeframe;
        renderAnalyticsPanel(container);
        syncDebugHook();
      });
    });
  }

  /* ------------------------------------------------------------------------
     Workflow Builder & Activity Feed
     ------------------------------------------------------------------------ */
  function renderWorkflow(runningId = null) {
    const canvas = document.getElementById('workflow-canvas');
    const logEl = document.getElementById('workflow-log');
    const logTextEl = document.getElementById('workflow-log-text');
    if (!canvas) return;

    canvas.innerHTML = state.workflowSteps
      .map((step, idx) => {
        const isRunning = runningId === step.id;
        const isDone = state.workflowCompleted.includes(step.id);
        const cls = [
          'wf-node',
          !step.enabled ? 'is-disabled' : '',
          isRunning ? 'is-running' : '',
          isDone ? 'is-done' : '',
        ]
          .filter(Boolean)
          .join(' ');

        const connector =
          idx < state.workflowSteps.length - 1
            ? `<div class="wf-connector ${isDone ? 'is-active' : ''}" aria-hidden="true"></div>`
            : '';

        const control = step.locked
          ? `<span class="switch-locked">LOCKED</span>`
          : `<button type="button" class="switch ${step.enabled ? 'is-on' : ''}" data-wf-toggle="${step.id}" role="switch" aria-checked="${step.enabled}" aria-label="Toggle ${escapeHtml(step.title)}"></button>`;

        return `
          <div class="${cls}" data-wf-node="${step.id}">
            <div class="wf-node-left">
              <span class="wf-index">${escapeHtml(step.index)}</span>
              <div class="wf-info">
                <div class="wf-kind">${escapeHtml(step.kind)}</div>
                <div class="wf-title">${escapeHtml(step.title)}</div>
                <div class="wf-meta">${escapeHtml(step.meta)}</div>
              </div>
            </div>
            ${control}
          </div>
          ${connector}
        `;
      })
      .join('');

    canvas.querySelectorAll('[data-wf-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const step = state.workflowSteps.find((s) => s.id === btn.dataset.wfToggle);
        if (!step || step.locked || state.workflowRunning) return;
        step.enabled = !step.enabled;
        state.workflowCompleted = [];
        state.workflowLog = `${step.title} ${step.enabled ? 'enabled' : 'disabled'}.`;
        renderWorkflow();
      });
    });

    if (logTextEl) logTextEl.textContent = state.workflowLog;
    if (logEl) logEl.classList.toggle('is-active', Boolean(runningId || state.workflowCompleted.length));
  }

  function runWorkflowTest() {
    if (state.workflowRunning) return;
    const runBtn = document.getElementById('run-workflow-btn');
    const activeSteps = state.workflowSteps.filter((s) => s.enabled);
    if (!activeSteps.length) return;

    state.workflowRunning = true;
    state.workflowCompleted = [];
    if (runBtn) runBtn.disabled = true;

    let idx = 0;
    const tick = () => {
      if (idx < activeSteps.length) {
        const current = activeSteps[idx];
        state.workflowLog = `[${formatNowTime()}] Running step ${current.index}: ${current.title}...`;
        renderWorkflow(current.id);
        idx += 1;
        setTimeout(() => {
          state.workflowCompleted.push(current.id);
          tick();
        }, 420);
      } else {
        const ts = formatNowTime();
        state.workflowRunning = false;
        state.workflowLog = `[${ts}] Simulation complete · ${activeSteps.length}/${state.workflowSteps.length} steps executed.`;
        if (runBtn) runBtn.disabled = false;
        renderWorkflow();

        state.activity.unshift({
          id: `ACT-${Date.now()}`,
          time: ts,
          actor: 'Relay Bot',
          text: `Test run succeeded (${activeSteps.length} active nodes)`,
          tag: 'Automation',
          type: 'automation',
        });
        state.activity = state.activity.slice(0, 7);
        renderActivityFeed();
        syncDebugHook();
      }
    };

    tick();
  }

  function renderActivityFeed() {
    const list = document.getElementById('activity-list');
    if (!list) return;

    document.querySelectorAll('[data-activity-filter]').forEach((btn) => {
      const active = btn.dataset.activityFilter === state.activityFilter;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    const items = state.activity.filter(
      (a) => state.activityFilter === 'all' || a.type === 'automation'
    );

    list.innerHTML = items
      .slice(0, 6)
      .map(
        (item) => `
          <div class="activity-item">
            <span class="activity-time">${escapeHtml(item.time)}</span>
            <div class="activity-body">
              <div class="activity-text"><strong>${escapeHtml(item.actor)}</strong> ${escapeHtml(item.text)}</div>
              <span class="activity-tag ${item.type === 'automation' ? 'is-automation' : ''}">${escapeHtml(item.tag)}</span>
            </div>
          </div>
        `
      )
      .join('');
  }

  /* ------------------------------------------------------------------------
     Bottom Bento Micro-Widgets
     ------------------------------------------------------------------------ */
  function renderMicroWidgets() {
    const viewsEl = document.getElementById('widget-views');
    if (viewsEl) {
      const chips = ['Active', 'Retainer', 'EU Region', 'High Value'];
      viewsEl.innerHTML = `
        <div class="chip-row">
          ${chips
            .map((chip) => {
              const active = state.activeViewChips.includes(chip);
              return `<button type="button" class="micro-chip ${active ? 'is-active' : ''}" data-view-chip="${chip}">${chip}</button>`;
            })
            .join('')}
        </div>
        <div class="micro-stat-line">
          <span>Filters active: ${state.activeViewChips.length}</span>
          <span>Latency: 14ms</span>
        </div>
      `;

      viewsEl.querySelectorAll('[data-view-chip]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const name = btn.dataset.viewChip;
          if (state.activeViewChips.includes(name)) {
            state.activeViewChips = state.activeViewChips.filter((c) => c !== name);
          } else {
            state.activeViewChips.push(name);
          }
          renderMicroWidgets();
        });
      });
    }

    const hygieneEl = document.getElementById('widget-hygiene');
    if (hygieneEl) {
      hygieneEl.innerHTML = `
        <div class="hygiene-row">
          <span>Auto-merge duplicate domains</span>
          <button type="button" class="switch ${state.hygieneAutoMerge ? 'is-on' : ''}" id="hygiene-switch" role="switch" aria-checked="${state.hygieneAutoMerge}" aria-label="Toggle auto-merge duplicate domains"></button>
        </div>
        <div class="micro-stat-line">
          <span>${state.hygieneAutoMerge ? 'Guard active' : 'Paused'}</span>
          <span>2 merged this week</span>
        </div>
      `;
      const sw = document.getElementById('hygiene-switch');
      if (sw) {
        sw.addEventListener('click', () => {
          state.hygieneAutoMerge = !state.hygieneAutoMerge;
          renderMicroWidgets();
        });
      }
    }

    const rolesEl = document.getElementById('widget-roles');
    if (rolesEl) {
      rolesEl.innerHTML = `
        ${Object.entries(state.roleAccess)
          .map(
            ([role, perm]) => `
              <div class="role-row">
                <span>${escapeHtml(role)}</span>
                <select class="role-select" data-role-select="${escapeHtml(role)}" aria-label="${escapeHtml(role)} permission">
                  ${['Full access', 'Edit deals', 'Tasks only']
                    .map((opt) => `<option value="${opt}" ${perm === opt ? 'selected' : ''}>${opt}</option>`)
                    .join('')}
                </select>
              </div>
            `
          )
          .join('')}
        <div class="micro-stat-line">
          <span id="roles-status-text">${escapeHtml(state.roleStatus)}</span>
          <span>Audit log on</span>
        </div>
      `;

      rolesEl.querySelectorAll('[data-role-select]').forEach((sel) => {
        sel.addEventListener('change', () => {
          const role = sel.dataset.roleSelect;
          state.roleAccess[role] = sel.value;
          state.roleStatus = `Updated: ${role} → ${sel.value}`;
          const statusEl = document.getElementById('roles-status-text');
          if (statusEl) statusEl.textContent = state.roleStatus;
        });
      });
    }
  }

  /* ------------------------------------------------------------------------
     Data Model Section
     ------------------------------------------------------------------------ */
  function renderDataModel() {
    const tabsEl = document.getElementById('model-tabs');
    const summaryEl = document.getElementById('model-summary');
    const previewEl = document.getElementById('model-preview');
    if (!tabsEl || !summaryEl || !previewEl) return;

    const current =
      DATA_MODEL_TABS.find((t) => t.id === state.activeModelTab) || DATA_MODEL_TABS[0];

    tabsEl.innerHTML = DATA_MODEL_TABS.map(
      (tab) => `
        <button
          type="button"
          class="model-tab ${tab.id === current.id ? 'is-active' : ''}"
          data-model-tab="${tab.id}"
          role="tab"
          aria-selected="${tab.id === current.id}"
        >
          <span>${escapeHtml(tab.label)}</span>
          <span class="mono-dim">${tab.id === current.id ? 'Active' : '→'}</span>
        </button>
      `
    ).join('');

    summaryEl.textContent = current.summary;

    const codeMarkup = current.codeLines
      .map((line) => {
        if (line.raw) {
          return `<div class="code-line"><span class="tok-brace">${escapeHtml(line.raw)}</span></div>`;
        }
        return `<div class="code-line"><span class="tok-key">${escapeHtml(line.k)}</span>: <span class="tok-${line.c}">${escapeHtml(line.v)}</span></div>`;
      })
      .join('');

    previewEl.innerHTML = `
      <div class="code-card">
        <div class="code-card-head">
          <span class="code-endpoint">${escapeHtml(current.endpoint)}</span>
          <span class="mono-dim">JSON</span>
        </div>
        <div class="code-body">${codeMarkup}</div>
      </div>

      <div class="record-card">
        <div class="record-card-head">
          <span class="mono-dim">${escapeHtml(current.record.id)}</span>
          <span class="record-badge">${escapeHtml(current.record.badge)}</span>
        </div>
        <div class="record-body">
          <div class="record-title">${escapeHtml(current.record.title)}</div>
          <div class="record-sub">${escapeHtml(current.record.subtitle)}</div>
          <div class="record-rows">
            ${current.record.rows
              .map(
                (r) => `
                  <div class="record-row">
                    <span class="record-row-label">${escapeHtml(r.label)}</span>
                    <span class="record-row-value">${escapeHtml(r.value)}</span>
                  </div>
                `
              )
              .join('')}
          </div>
        </div>
      </div>
    `;

    tabsEl.querySelectorAll('[data-model-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeModelTab = btn.dataset.modelTab;
        renderDataModel();
        syncDebugHook();
      });
    });
  }

  /* ------------------------------------------------------------------------
     Pricing Section
     ------------------------------------------------------------------------ */
  function renderPricing() {
    const grid = document.getElementById('pricing-grid');
    if (!grid) return;

    document.querySelectorAll('[data-billing]').forEach((btn) => {
      const active = btn.dataset.billing === state.billing;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    const existingCards = grid.querySelectorAll('.pricing-col');
    if (!existingCards.length) {
      grid.innerHTML = PRICING_TIERS.map((tier) => {
        const price = state.billing === 'annual' ? tier.annual : tier.monthly;
        return `
          <article class="pricing-col ${tier.featured ? 'is-featured' : ''}" data-tier-id="${escapeHtml(tier.id)}">
            <div class="pricing-col-top">
              <h3 class="tier-name">${escapeHtml(tier.name)}</h3>
              ${tier.badge ? `<span class="tier-badge">${escapeHtml(tier.badge)}</span>` : ''}
            </div>
            <p class="tier-desc">${escapeHtml(tier.description)}</p>
            <div class="tier-price-row">
              <span class="tier-price" data-price-value="${price}">€${price}</span>
              <span class="tier-unit">${escapeHtml(tier.unit)}${state.billing === 'annual' && price > 0 ? ' · billed yearly' : ''}</span>
            </div>
            <ul class="tier-features">
              ${tier.features
                .map(
                  (f) => `
                    <li class="tier-feature">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="m5 12 5 5L20 7" />
                      </svg>
                      <span>${escapeHtml(f)}</span>
                    </li>
                  `
                )
                .join('')}
            </ul>
            <button
              type="button"
              class="btn ${tier.featured ? 'btn-primary' : 'btn-secondary'} btn-full"
              data-open-demo="pricing"
              data-plan-choice="${escapeHtml(tier.name)}"
            >${escapeHtml(tier.cta)}</button>
          </article>
        `;
      }).join('');

      grid.querySelectorAll('[data-open-demo]').forEach((btn) => {
        btn.addEventListener('click', () => openDemoModal(btn.dataset.planChoice, 'pricing'));
      });
      return;
    }

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    PRICING_TIERS.forEach((tier) => {
      const card = grid.querySelector(`[data-tier-id="${tier.id}"]`);
      if (!card) return;
      const priceEl = card.querySelector('.tier-price');
      const unitEl = card.querySelector('.tier-unit');
      const target = state.billing === 'annual' ? tier.annual : tier.monthly;

      if (unitEl) {
        unitEl.textContent = `${tier.unit}${state.billing === 'annual' && target > 0 ? ' · billed yearly' : ''}`;
      }

      if (priceEl) {
        const start = Number(priceEl.dataset.priceValue ?? target);
        priceEl.dataset.priceValue = String(target);
        gsap.killTweensOf(priceEl);
        if (prefersReduced || start === target) {
          priceEl.textContent = `€${target}`;
        } else {
          const counter = { val: start };
          gsap.to(counter, {
            val: target,
            duration: 0.32,
            ease: 'power2.out',
            onUpdate: () => {
              priceEl.textContent = `€${Math.round(counter.val)}`;
            },
            onComplete: () => {
              priceEl.textContent = `€${target}`;
            },
          });
        }
      }
    });
  }

  /* ------------------------------------------------------------------------
     State Mutations
     ------------------------------------------------------------------------ */
  function setActiveView(viewName) {
    if (!['overview', 'pipeline', 'tasks', 'analytics'].includes(viewName)) return;
    state.activeView = viewName;
    renderWorkspacePanel();
  }

  function cycleDealStage(dealId) {
    const deal = state.deals.find((d) => d.id === dealId);
    if (!deal) return;
    const nextIdx = (STAGES.indexOf(deal.stage) + 1) % STAGES.length;
    deal.stage = STAGES[nextIdx];
    deal.updated = 'Just now';

    state.activity.unshift({
      id: `ACT-${Date.now()}`,
      time: formatNowTime(),
      actor: 'Elena Vance',
      text: `Moved ${deal.id} (${deal.client}) to ${deal.stage}`,
      tag: 'Pipeline',
      type: 'manual',
    });
    state.activity = state.activity.slice(0, 7);

    renderWorkspacePanel();
    renderActivityFeed();
  }

  function toggleTask(taskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;
    task.done = !task.done;
    renderWorkspacePanel();
  }

  function focusWorkspaceAndFilterClient(clientName) {
    state.activeView = 'pipeline';
    state.stageFilter = 'All';
    state.searchQuery = clientName;
    renderWorkspacePanel();
    const el = document.getElementById('workspace-preview');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  /* ------------------------------------------------------------------------
     Command Palette
     ------------------------------------------------------------------------ */
  function getCmdkCommands(query) {
    const q = query.trim().toLowerCase();
    const all = [
      { group: 'Workspace Views', label: 'Open Overview view', hint: 'Tab', run: () => { setActiveView('overview'); scrollToPreview(); } },
      { group: 'Workspace Views', label: 'Open Pipeline view', hint: 'Tab', run: () => { setActiveView('pipeline'); scrollToPreview(); } },
      { group: 'Workspace Views', label: 'Open Tasks view', hint: 'Tab', run: () => { setActiveView('tasks'); scrollToPreview(); } },
      { group: 'Workspace Views', label: 'Open Analytics view', hint: 'Tab', run: () => { setActiveView('analytics'); scrollToPreview(); } },
      { group: 'Actions', label: 'Run Workflow simulation', hint: 'Action', run: () => { document.getElementById('workflows')?.scrollIntoView({ behavior: 'smooth' }); setTimeout(runWorkflowTest, 350); } },
      { group: 'Actions', label: 'Request Portfolio Demo Access', hint: 'Modal', run: () => openDemoModal('Pro') },
      { group: 'Sections', label: 'Jump to Workflows & Bento', hint: '#workflows', run: () => document.getElementById('workflows')?.scrollIntoView({ behavior: 'smooth' }) },
      { group: 'Sections', label: 'Jump to Data Architecture', hint: '#architecture', run: () => document.getElementById('architecture')?.scrollIntoView({ behavior: 'smooth' }) },
      { group: 'Sections', label: 'Jump to Pricing', hint: '#pricing', run: () => document.getElementById('pricing')?.scrollIntoView({ behavior: 'smooth' }) },
      ...state.deals.map((d) => ({
        group: 'Clients',
        label: `Filter client: ${d.client}`,
        hint: `${d.id} · ${d.stage}`,
        run: () => focusWorkspaceAndFilterClient(d.client),
      })),
    ];

    if (!q) return all;
    return all.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        cmd.group.toLowerCase().includes(q) ||
        cmd.hint.toLowerCase().includes(q)
    );
  }

  function scrollToPreview() {
    document.getElementById('workspace-preview')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function renderCmdkList() {
    const input = document.getElementById('cmdk-input');
    const list = document.getElementById('cmdk-list');
    if (!list || !input) return;

    const cmds = getCmdkCommands(input.value);
    if (state.cmdkSelectedIndex >= cmds.length) state.cmdkSelectedIndex = 0;

    if (!cmds.length) {
      list.innerHTML = `<div class="cmdk-empty">No matching commands or clients found.</div>`;
      return;
    }

    let lastGroup = '';
    list.innerHTML = cmds
      .map((cmd, idx) => {
        const heading =
          cmd.group !== lastGroup
            ? `<div class="cmdk-group-label">${escapeHtml(cmd.group)}</div>`
            : '';
        lastGroup = cmd.group;
        return `
          ${heading}
          <button
            type="button"
            class="cmdk-item ${idx === state.cmdkSelectedIndex ? 'is-selected' : ''}"
            role="option"
            aria-selected="${idx === state.cmdkSelectedIndex}"
            data-cmdk-idx="${idx}"
          >
            <span>${escapeHtml(cmd.label)}</span>
            <span class="cmdk-item-hint">${escapeHtml(cmd.hint)}</span>
          </button>
        `;
      })
      .join('');

    list.querySelectorAll('[data-cmdk-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.cmdkIdx);
        closeCmdk();
        cmds[idx]?.run();
      });
    });
  }

  function openCmdk() {
    const modal = document.getElementById('cmdk-modal');
    const input = document.getElementById('cmdk-input');
    if (!modal || !input) return;
    closeDemoModal();
    modal.hidden = false;
    input.value = '';
    state.cmdkSelectedIndex = 0;
    renderCmdkList();
    setTimeout(() => input.focus(), 20);
  }

  function closeCmdk() {
    const modal = document.getElementById('cmdk-modal');
    if (modal) modal.hidden = true;
  }

  /* ------------------------------------------------------------------------
     Portfolio Demo Access Modal
     ------------------------------------------------------------------------ */
  function openDemoModal(preselectedPlan, mode = 'signup') {
    const modal = document.getElementById('demo-modal');
    const titleEl = document.getElementById('demo-modal-title');
    const form = document.getElementById('demo-form');
    const confirm = document.getElementById('demo-confirmation');
    const summary = document.getElementById('demo-confirm-summary');
    const planSelect = document.getElementById('demo-plan');
    const errorEl = document.getElementById('demo-error');
    if (!modal || !form || !confirm) return;

    closeCmdk();
    if (errorEl) errorEl.hidden = true;
    if (titleEl) {
      titleEl.textContent =
        mode === 'login' ? 'Sign in to demo workspace' : 'Request sandbox access';
    }

    if (preselectedPlan && planSelect && ['Free', 'Pro', 'Scale'].includes(preselectedPlan)) {
      planSelect.value = preselectedPlan;
    }

    if (state.demoSaved) {
      form.hidden = true;
      confirm.hidden = false;
      if (summary) {
        summary.textContent = `Reserved "${state.demoSaved.studio}" (${state.demoSaved.plan} demo plan) for ${state.demoSaved.email}.`;
      }
    } else {
      form.hidden = false;
      confirm.hidden = true;
    }

    modal.hidden = false;
    if (!state.demoSaved) {
      setTimeout(() => document.getElementById('demo-studio')?.focus(), 20);
    }
  }

  function closeDemoModal() {
    const modal = document.getElementById('demo-modal');
    if (modal) modal.hidden = true;
  }

  /* ------------------------------------------------------------------------
     Initial Mount & Event Binding
     ------------------------------------------------------------------------ */
  function bindStaticControls() {
    // Hero workspace tabs & sidebar items
    document.querySelectorAll('[data-view-tab]').forEach((el) => {
      el.addEventListener('click', () => setActiveView(el.dataset.viewTab));
    });

    // Sidebar quick stage filters
    document.querySelectorAll('[data-quick-stage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeView = 'pipeline';
        state.stageFilter = btn.dataset.quickStage;
        state.searchQuery = '';
        renderWorkspacePanel();
      });
    });

    // Jump to interactive demo
    document.getElementById('jump-demo-btn')?.addEventListener('click', () => {
      setActiveView('pipeline');
      scrollToPreview();
    });

    // Workflow test button
    document.getElementById('run-workflow-btn')?.addEventListener('click', runWorkflowTest);

    // Activity filter pills
    document.querySelectorAll('[data-activity-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activityFilter = btn.dataset.activityFilter;
        renderActivityFeed();
        syncDebugHook();
      });
    });

    // Pricing billing toggle
    document.querySelectorAll('[data-billing]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.billing = btn.dataset.billing;
        renderPricing();
        syncDebugHook();
      });
    });

    // Command palette triggers & input
    document.querySelectorAll('[data-open-cmdk]').forEach((btn) => {
      btn.addEventListener('click', openCmdk);
    });
    document.querySelectorAll('[data-close-cmdk]').forEach((btn) => {
      btn.addEventListener('click', closeCmdk);
    });
    document.getElementById('cmdk-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'cmdk-modal') closeCmdk();
    });

    const cmdkInput = document.getElementById('cmdk-input');
    if (cmdkInput) {
      cmdkInput.addEventListener('input', () => {
        state.cmdkSelectedIndex = 0;
        renderCmdkList();
      });
      cmdkInput.addEventListener('keydown', (e) => {
        const cmds = getCmdkCommands(cmdkInput.value);
        if (!cmds.length) return;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          state.cmdkSelectedIndex = (state.cmdkSelectedIndex + 1) % cmds.length;
          renderCmdkList();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          state.cmdkSelectedIndex = (state.cmdkSelectedIndex - 1 + cmds.length) % cmds.length;
          renderCmdkList();
        } else if (e.key === 'Enter') {
          e.preventDefault();
          const chosen = cmds[state.cmdkSelectedIndex];
          closeCmdk();
          chosen?.run();
        }
      });
    }

    // Demo modal triggers & form (skip pricing cards, which bind their own plan choice)
    document.querySelectorAll('[data-open-demo]:not([data-plan-choice])').forEach((btn) => {
      btn.addEventListener('click', () => openDemoModal('Pro', btn.dataset.openDemo || 'signup'));
    });
    document.querySelectorAll('[data-close-demo]').forEach((btn) => {
      btn.addEventListener('click', closeDemoModal);
    });
    document.getElementById('demo-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'demo-modal') closeDemoModal();
    });

    const demoForm = document.getElementById('demo-form');
    if (demoForm) {
      demoForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const studio = document.getElementById('demo-studio')?.value.trim() || '';
        const email = document.getElementById('demo-email')?.value.trim() || '';
        const plan = document.getElementById('demo-plan')?.value || 'Pro';
        const errorEl = document.getElementById('demo-error');

        if (!studio || !email || !email.includes('@')) {
          if (errorEl) {
            errorEl.textContent = 'Please enter a studio name and valid demo email address.';
            errorEl.hidden = false;
          }
          return;
        }

        if (errorEl) errorEl.hidden = true;
        saveDemoState({
          studio,
          email,
          plan,
          savedAt: new Date().toISOString(),
        });
        syncDebugHook();
        openDemoModal(plan);
      });
    }

    document.getElementById('demo-reset-btn')?.addEventListener('click', () => {
      clearDemoState();
      syncDebugHook();
      openDemoModal('Pro');
    });
  }

  function init() {
    renderTrustStrip();
    renderWorkspacePanel();
    renderWorkflow();
    renderActivityFeed();
    renderMicroWidgets();
    renderDataModel();
    renderPricing();
    bindStaticControls();
    syncDebugHook();
  }

  return {
    init,
    openCmdk,
    closeCmdk,
    closeDemoModal,
  };
}
