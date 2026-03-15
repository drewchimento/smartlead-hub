// SmartLead Hub — Main Application
// SPA Router + Page Renderers

(function() {
  'use strict';

  let currentPage = 'dashboard';
  let charts = {};

  // ============ Utilities ============
  function $(selector) { return document.querySelector(selector); }
  function $$(selector) { return document.querySelectorAll(selector); }

  function showToast(message, type = 'success') {
    const container = $('#toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 4000);
  }

  function showModal(title, bodyHtml, footerHtml = '') {
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = bodyHtml;
    $('#modal-footer').innerHTML = footerHtml;
    $('#modal-overlay').classList.add('active');
  }

  function hideModal() {
    $('#modal-overlay').classList.remove('active');
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function formatNumber(num) {
    if (num === null || num === undefined) return '0';
    return Number(num).toLocaleString();
  }

  function badgeClass(status) {
    if (!status) return 'badge-draft';
    const s = status.toLowerCase();
    if (s === 'active' || s === 'completed') return 'badge-active';
    if (s === 'draft' || s === 'started') return 'badge-draft';
    if (s === 'paused' || s === 'inprogress' || s === 'processing') return 'badge-paused';
    if (s === 'stopped' || s === 'blocked' || s === 'failed') return 'badge-stopped';
    if (s.includes('interested')) return 'badge-interested';
    if (s.includes('meeting')) return 'badge-meeting';
    return 'badge-draft';
  }

  function destroyCharts() {
    Object.values(charts).forEach(c => { try { c.destroy(); } catch(e) {} });
    charts = {};
  }

  // ============ Router ============
  function navigateTo(page) {
    currentPage = page;
    destroyCharts();

    $$('.nav-item[data-page]').forEach(item => {
      item.classList.toggle('active', item.dataset.page === page);
    });

    const main = $('#main-content');
    main.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:60vh"><div class="spinner" style="width:40px;height:40px"></div></div>';

    switch(page) {
      case 'dashboard': renderDashboard(); break;
      case 'upload': renderUpload(); break;
      case 'scrape': renderScrape(); break;
      case 'campaigns': renderCampaigns(); break;
      case 'leads': renderLeads(); break;
      case 'analytics': renderAnalytics(); break;
      default: renderDashboard();
    }
  }

  // ============ Page: Dashboard ============
  async function renderDashboard() {
    const [stats, hotLeads] = await Promise.all([
      API.getDashboardStats(),
      API.getHotLeads()
    ]);

    const main = $('#main-content');
    main.innerHTML = `
      <div class="page-header">
        <h2>Dashboard</h2>
        <div class="page-header-actions">
          <button class="btn btn-cta" id="btn-quick-upload">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            Upload Leads
          </button>
        </div>
      </div>
      <div class="page-body">
        <div class="stat-grid">
          <div class="stat-card">
            <div class="stat-card-icon blue">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4-4v2"/><circle cx="9" cy="7" r="4"/></svg>
            </div>
            <div class="stat-card-label">Total Leads</div>
            <div class="stat-card-value">${formatNumber(stats.totalLeads)}</div>
          </div>
          <div class="stat-card">
            <div class="stat-card-icon green">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
            </div>
            <div class="stat-card-label">Active Campaigns</div>
            <div class="stat-card-value">${formatNumber(stats.activeCampaigns)}</div>
          </div>
          <div class="stat-card">
            <div class="stat-card-icon orange">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
            </div>
            <div class="stat-card-label">Total Opens</div>
            <div class="stat-card-value">${formatNumber(stats.totalOpens)}</div>
          </div>
          <div class="stat-card">
            <div class="stat-card-icon red">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>
            </div>
            <div class="stat-card-label">Total Replies</div>
            <div class="stat-card-value">${formatNumber(stats.totalReplies)}</div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card-header">
              <h3>Hot Leads</h3>
              <span class="badge badge-interested">${hotLeads.length} leads</span>
            </div>
            <div class="card-body" style="padding:0">
              ${hotLeads.length > 0 ? `
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Company</th>
                      <th>Category</th>
                      <th>Replies</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${hotLeads.map(h => `
                      <tr style="cursor:pointer" data-lead-id="${h.lead_id}">
                        <td><strong>${h.lead?.first_name || ''} ${h.lead?.last_name || ''}</strong><br><span style="color:var(--color-text-secondary);font-size:var(--font-size-xs)">${h.lead?.email || ''}</span></td>
                        <td>${h.lead?.company_name || '—'}</td>
                        <td><span class="badge ${badgeClass(h.category)}">${h.category || '—'}</span></td>
                        <td>${h.reply_count || 0}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              ` : `
                <div class="empty-state">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>
                  <h3>No hot leads yet</h3>
                  <p>Upload leads and launch a campaign to see interested prospects here</p>
                </div>
              `}
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h3>Recent Uploads</h3>
              <button class="btn btn-ghost btn-sm" id="btn-view-uploads">View All</button>
            </div>
            <div class="card-body" style="padding:0">
              ${stats.recentBatches.length > 0 ? `
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Valid</th>
                      <th>Invalid</th>
                      <th>Dupes</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${stats.recentBatches.map(b => `
                      <tr>
                        <td>${formatDate(b.created_at)}</td>
                        <td style="color:var(--color-success);font-weight:600">${b.valid_leads || 0}</td>
                        <td style="color:var(--color-danger)">${b.invalid_leads || 0}</td>
                        <td style="color:var(--color-warning)">${b.duplicate_leads || 0}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              ` : `
                <div class="empty-state">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                  <h3>No uploads yet</h3>
                  <p>Upload your first CSV to get started</p>
                </div>
              `}
            </div>
          </div>
        </div>
      </div>
    `;

    // Event listeners
    const quickUpload = $('#btn-quick-upload');
    if (quickUpload) quickUpload.addEventListener('click', () => navigateTo('upload'));
    const viewUploads = $('#btn-view-uploads');
    if (viewUploads) viewUploads.addEventListener('click', () => navigateTo('upload'));
  }

  // ============ Page: Upload Leads ============
  async function renderUpload() {
    const { data: history } = await API.getUploadHistory();

    const main = $('#main-content');
    main.innerHTML = `
      <div class="page-header">
        <h2>Upload Leads</h2>
      </div>
      <div class="page-body">
        <div class="card" style="margin-bottom:var(--space-8)">
          <div class="card-body">
            <div class="upload-zone" id="upload-zone">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
              </svg>
              <h3>Drop your CSV file here</h3>
              <p>or <strong style="color:var(--color-primary);cursor:pointer">browse files</strong> to upload</p>
              <p style="margin-top:var(--space-2);font-size:var(--font-size-xs)">Supports .csv files with email, first_name, last_name columns</p>
              <input type="file" id="file-input" accept=".csv" style="display:none">
            </div>
          </div>
        </div>

        <div id="upload-progress" style="display:none" class="card" style="margin-bottom:var(--space-8)">
          <div class="card-body">
            <div style="display:flex;align-items:center;gap:var(--space-4);margin-bottom:var(--space-4)">
              <div class="spinner"></div>
              <span>Processing upload...</span>
            </div>
            <div class="loading-bar"></div>
          </div>
        </div>

        <div id="upload-result" style="display:none"></div>

        <div class="card">
          <div class="card-header">
            <h3>Upload History</h3>
          </div>
          <div class="card-body" style="padding:0">
            ${(history && history.length > 0) ? `
              <table class="data-table">
                <thead>
                  <tr>
                    <th>File</th>
                    <th>Date</th>
                    <th>Total</th>
                    <th>Valid</th>
                    <th>Invalid</th>
                    <th>Dupes</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${history.map(b => `
                    <tr>
                      <td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${b.file_name}</td>
                      <td>${formatDate(b.created_at)}</td>
                      <td>${b.total_rows}</td>
                      <td style="color:var(--color-success);font-weight:600">${b.valid_leads}</td>
                      <td style="color:var(--color-danger)">${b.invalid_leads}</td>
                      <td style="color:var(--color-warning)">${b.duplicate_leads}</td>
                      <td><span class="badge ${badgeClass(b.status)}">${b.status}</span></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            ` : `
              <div class="empty-state">
                <h3>No uploads yet</h3>
                <p>Upload your first CSV file above</p>
              </div>
            `}
          </div>
        </div>
      </div>
    `;

    // File upload handlers
    const zone = $('#upload-zone');
    const fileInput = $('#file-input');

    zone.addEventListener('click', () => fileInput.click());
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('drag-over'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('drag-over');
      const file = e.dataTransfer.files[0];
      if (file && file.name.endsWith('.csv')) handleUpload(file);
      else showToast('Please upload a .csv file', 'error');
    });

    fileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) handleUpload(file);
    });
  }

  async function handleUpload(file) {
    const progress = $('#upload-progress');
    const result = $('#upload-result');
    progress.style.display = 'block';
    result.style.display = 'none';

    const { data, error } = await API.uploadCSV(file);

    progress.style.display = 'none';

    if (error) {
      showToast(`Upload failed: ${error.message || 'Unknown error'}`, 'error');
      return;
    }

    result.style.display = 'block';
    result.innerHTML = `
      <div class="stat-grid" style="margin-bottom:var(--space-6)">
        <div class="stat-card">
          <div class="stat-card-icon blue">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
          </div>
          <div class="stat-card-label">Total Rows</div>
          <div class="stat-card-value">${formatNumber(data.total_rows)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-icon green">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
          </div>
          <div class="stat-card-label">Valid Leads</div>
          <div class="stat-card-value" style="color:var(--color-success)">${formatNumber(data.valid_leads)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-icon red">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
          </div>
          <div class="stat-card-label">Invalid</div>
          <div class="stat-card-value" style="color:var(--color-danger)">${formatNumber(data.invalid_leads)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-icon orange">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>
          </div>
          <div class="stat-card-label">Duplicates</div>
          <div class="stat-card-value" style="color:var(--color-warning)">${formatNumber(data.duplicate_leads)}</div>
        </div>
      </div>
    `;

    showToast(`Successfully uploaded ${data.valid_leads} leads!`);
  }

  // ============ Page: Scrape Leads ============
  async function renderScrape() {
    const { data: history } = await API.getScrapeHistory();

    const main = $('#main-content');
    main.innerHTML = `
      <div class="page-header">
        <h2>Find & Scrape New Leads</h2>
      </div>
      <div class="page-body">
        
        <div class="grid-2" style="margin-bottom:var(--space-8)">
          <!-- Scraper 1: Apollo (B2B) -->
          <div>
            <div style="display:flex;align-items:center;gap:var(--space-2);margin-bottom:var(--space-4)">
              <div class="stat-card-icon orange" style="width:24px;height:24px;margin:0"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg></div>
              <h3 style="margin:0;font-size:var(--font-size-lg)">B2B Startups & Orgs Scraper</h3>
            </div>
            <div class="apify-container">
              <div class="apify-header-bar" style="padding:var(--space-3) var(--space-4);border-bottom:1px solid var(--color-border);background:var(--color-bg)">
                📊 Total Results - Can fetch 50K per run
              </div>
              <div style="padding:var(--space-3);border-bottom:1px solid var(--color-border)">
                <input type="number" class="form-input" id="apollo-max" value="10000" style="max-width:150px">
              </div>
              
              <details class="apify-group" open>
                <summary>📧 Email Status</summary>
                <div class="apify-group-content">
                  <div class="form-group">
                      <label class="form-label">Email Status <span style="font-weight:normal;color:var(--color-text-secondary)">❓</span></label>
                      <select class="form-select" id="apollo-emails">
                        <option value="validated">Validated</option>
                        <option value="all">All</option>
                        <option value="catch_all">Catch-All</option>
                        <option value="bounced">Bounced</option>
                      </select>
                  </div>
                </div>
              </details>
              
              <details class="apify-group">
                <summary>🏢 Company Website</summary>
                <div class="apify-group-content">
                  <div class="form-group">
                      <label class="form-label">Include Company Website/Domain e.g. google.com, https://apple.com, www.tesla.com <span style="font-weight:normal;color:var(--color-text-secondary)">❓</span></label>
                      <input type="text" class="form-input" id="apollo-website" placeholder="Add domain...">
                  </div>
                </div>
              </details>

              <details class="apify-group" open>
                <summary>👥 Size</summary>
                <div class="apify-group-content">
                  <div class="form-group">
                      <label class="form-label">Company Size <span style="font-weight:normal;color:var(--color-text-secondary)">❓</span></label>
                      <select class="form-select" id="apollo-size">
                        <option value="">Select size...</option>
                        <option value="1-10">1-10</option>
                        <option value="11-50">11-50</option>
                        <option value="51-200">51-200</option>
                        <option value="201-500">201-500</option>
                        <option value="501-1000">501-1000</option>
                        <option value="1001-5000">1001-5000</option>
                        <option value="5001-10000">5001-10000</option>
                        <option value="10001+">10001+</option>
                      </select>
                  </div>
                </div>
              </details>
              
              <details class="apify-group">
                <summary>🏭 Industry</summary>
                <div class="apify-group-content">
                  <div class="form-group"><label class="form-label">Industry</label><input type="text" class="form-input" id="apollo-industry" placeholder="Software, Finance, Retail..."></div>
                </div>
              </details>
              
              <details class="apify-group">
                <summary>🏭 Keywords</summary>
                <div class="apify-group-content">
                  <div class="form-group"><label class="form-label">Keywords</label><input type="text" class="form-input" id="apollo-keywords" placeholder="Logistics, Marketing..."></div>
                </div>
              </details>
              
              <details class="apify-group">
                <summary>💰 Revenue</summary>
                <div class="apify-group-content">
                  <div class="form-group"><label class="form-label">Revenue Filter</label><input type="text" class="form-input" id="apollo-revenue" placeholder="E.g. 1M-10M"></div>
                </div>
              </details>

              <details class="apify-group">
                <summary>💰 Funding</summary>
                <div class="apify-group-content">
                  <div class="form-group" style="display:flex;gap:var(--space-2)">
                      <div style="flex:1"><label class="form-label">Funding Since</label><input type="date" class="form-input" id="apollo-start" value="2020-01-01"></div>
                      <div style="flex:1"><label class="form-label">Funding Until</label><input type="date" class="form-input" id="apollo-end" value="2024-12-31"></div>
                  </div>
                </div>
              </details>
              
              <div style="padding:var(--space-4);background:var(--color-bg);border-top:1px solid var(--color-border);display:flex;align-items:center;gap:var(--space-2)">
                <button class="btn btn-success" style="background:#10B981;color:white;border:none" id="btn-start-apollo">▶ Start</button>
              </div>
            </div>
          </div>

          <!-- Scraper 2: Google Maps -->
          <div>
            <div style="display:flex;align-items:center;gap:var(--space-2);margin-bottom:var(--space-4)">
              <div class="stat-card-icon blue" style="width:24px;height:24px;margin:0"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg></div>
              <h3 style="margin:0;font-size:var(--font-size-lg)">Google Maps Scraper</h3>
            </div>
            
            <div class="apify-container">
              <div class="apify-header-bar" style="padding:var(--space-3) var(--space-4);border-bottom:1px solid var(--color-border);background:var(--color-bg)">
                💯 Number of places to extract (per each search term or URL)
              </div>
              <div style="padding:var(--space-3);border-bottom:1px solid var(--color-border)">
                <input type="number" class="form-input" id="gmap-max" value="50" style="max-width:150px">
              </div>
              
              <div style="padding:var(--space-3) var(--space-4);border-bottom:1px solid var(--color-border);display:flex;align-items:center;gap:var(--space-3);background:var(--color-bg)">
                <span style="font-weight:500;font-size:var(--font-size-sm)">🌍 Language</span>
                <select class="form-select" id="gmap-lang" style="flex:1">
                  <option value="en">English</option>
                  <option value="es">Spanish</option>
                  <option value="fr">French</option>
                </select>
              </div>

              <div style="padding:var(--space-3) var(--space-4);border-bottom:1px solid var(--color-border);background:var(--color-bg)">
                <div class="form-group" style="margin-bottom:0"><label class="form-label" style="margin-bottom:0;display:flex;align-items:center;gap:var(--space-2)">🔍 Search Terms / URLs</label>
                <input type="text" class="form-input" id="gmap-query" placeholder="e.g. coffee shops in seattle" style="margin-top:var(--space-2)"></div>
              </div>

              <details class="apify-group" open>
                <summary>🔍 Add-on: Search filters & categories</summary>
                <div class="apify-group-content">
                  <p style="font-size:13px;line-height:1.5;color:var(--color-text-secondary);margin-top:0;margin-bottom:var(--space-3)">You can limit the places that are scraped based on these filters; you can choose as many filters and they are charged <strong>$0.001</strong> per result per filter field used. See detailed prices <a href="#">here</a>.</p>
                  <p style="font-size:13px;line-height:1.5;color:var(--color-text-secondary);margin-top:0;margin-bottom:var(--space-3)">In the Categories field below, you are charged only once regardless of how many of the 4000 available categories are used, and we encourage you to use as many categories as you want to increase the number of relevant results (for example, Hotels, Seaside Hotels etc).</p>
                  <p style="font-size:13px;line-height:1.5;color:var(--color-text-secondary);margin-top:0;margin-bottom:var(--space-4)">Using categories can sometimes lead to false negatives, as many places do not properly categorize themselves. See the <a href="#">detailed description</a>.</p>
                  
                  <div class="form-group">
                    <label class="form-label" style="display:flex;align-items:center;gap:4px">📊 Place categories ($) <span style="font-weight:normal;color:var(--color-text-secondary)">❓</span></label>
                    <select class="form-select" id="gmap-categories">
                      <option value="">Select...</option>
                      <option value="restaurant">Restaurant</option>
                      <option value="hotel">Hotel</option>
                      <option value="cafe">Cafe</option>
                      <option value="bar">Bar</option>
                      <option value="software_company">Software Company</option>
                    </select>
                  </div>
                  
                  <div class="form-group">
                    <label class="form-label" style="display:flex;align-items:center;gap:4px">Get exact name matches (no similar results) ($) <span style="font-weight:normal;color:var(--color-text-secondary)">❓</span></label>
                    <select class="form-select" id="gmap-exact-match">
                      <option value="false">Scrape all places as provided by Google</option>
                      <option value="true">Only exact name matches</option>
                    </select>
                  </div>
                  
                  <div class="form-group">
                    <label class="form-label" style="display:flex;align-items:center;gap:4px">Set a minimum star rating ($) <span style="font-weight:normal;color:var(--color-text-secondary)">❓</span></label>
                    <select class="form-select" id="gmap-min-rating">
                      <option value="">All</option>
                      <option value="1">1 Star</option>
                      <option value="2">2 Stars</option>
                      <option value="3">3 Stars</option>
                      <option value="4">4 Stars</option>
                      <option value="4.5">4.5 Stars</option>
                    </select>
                  </div>
                  
                  <div class="form-group">
                    <label class="form-label" style="display:flex;align-items:center;gap:4px">Scrape places with/without a website ($) <span style="font-weight:normal;color:var(--color-text-secondary)">❓</span></label>
                    <select class="form-select" id="gmap-website-filter">
                      <option value="all">Scrape all places</option>
                      <option value="withWebsite">With a website</option>
                      <option value="withoutWebsite">Without a website</option>
                    </select>
                  </div>
                  
                  <div class="form-group" style="display:flex;align-items:center;gap:var(--space-2);margin-bottom:0">
                    <input type="checkbox" id="gmap-skip-closed">
                    <label for="gmap-skip-closed" style="font-size:var(--font-size-sm);font-weight:500;cursor:pointer">⏩ Skip closed places ($) <span style="font-weight:normal;color:var(--color-text-secondary)">❓</span></label>
                  </div>
                </div>
              </details>
              <details class="apify-group">
                <summary>📌 Add-on: Additional place details scraping</summary>
                <div class="apify-group-content"><p style="font-size:var(--font-size-xs);color:var(--color-text-secondary);margin:0">Scrape extra details like opening hours, attributes, etc.</p></div>
              </details>
              <details class="apify-group">
                <summary>🏢 Add-on: Company contacts enrichment</summary>
                <div class="apify-group-content"><p style="font-size:var(--font-size-xs);color:var(--color-text-secondary);margin:0">Find social media profiles and generic emails.</p></div>
              </details>
              <details class="apify-group">
                <summary>👥 Add-on: Business leads enrichment</summary>
                <div class="apify-group-content"><p style="font-size:var(--font-size-xs);color:var(--color-text-secondary);margin:0">Find personal emails of decision makers.</p></div>
              </details>
              <details class="apify-group">
                <summary>⭐ Add-on: Reviews</summary>
                <div class="apify-group-content"><p style="font-size:var(--font-size-xs);color:var(--color-text-secondary);margin:0">Scrape reviews and ratings.</p></div>
              </details>
              <details class="apify-group">
                <summary>🖼 Add-on: Images</summary>
                <div class="apify-group-content"><p style="font-size:var(--font-size-xs);color:var(--color-text-secondary);margin:0">Scrape image URLs.</p></div>
              </details>
              
              <div style="padding:var(--space-4);background:var(--color-bg);border-top:1px solid var(--color-border);display:flex;align-items:center;gap:var(--space-2)">
                <button class="btn btn-success" style="background:#10B981;color:white;border:none" id="btn-start-gmap">▶ Start</button>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3>Recent Scraping Runs</h3>
            <button class="btn btn-ghost btn-sm" id="btn-refresh-scrapes">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/></svg>
            </button>
          </div>
          <div class="card-body" style="padding:0">
            ${(history && history.length > 0) ? `
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Type \/ Query</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Leads Found</th>
                  </tr>
                </thead>
                <tbody>
                  ${history.map(r => `
                    <tr>
                      <td>
                        <span class="badge ${r.search_query?.type === 'apollo' ? 'badge-interested' : 'badge-draft'}" style="margin-right:8px">${r.search_query?.type === 'apollo' ? 'Apollo' : 'Maps'}</span>
                        <strong>${r.search_query?.query || '—'}</strong>
                      </td>
                      <td>${formatDate(r.created_at)}</td>
                      <td><span class="badge ${r.status === 'completed' ? 'badge-active' : (r.status === 'failed' ? 'badge-stopped' : 'badge-paused')}">${r.status.toUpperCase()}</span></td>
                      <td>${r.total_leads_found || 0}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            ` : `
              <div class="empty-state">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                <h3>No scrapes yet</h3>
                <p>Run your first search above to start finding leads.</p>
              </div>
            `}
          </div>
        </div>
      </div>
    `;

    // Event Listeners
    const btnStartGmap = $('#btn-start-gmap');
    if (btnStartGmap) {
      btnStartGmap.addEventListener('click', async () => {
        const query = $('#gmap-query').value.trim();
        if (!query) return showToast('Please enter a search query', 'error');

        btnStartGmap.disabled = true;
        btnStartGmap.innerHTML = '<div class="spinner" style="width:16px;height:16px;margin:0 auto"></div>';

        const payload = {
          searchQuery: query,
          maxPlaces: parseInt($('#gmap-max').value) || 50,
          language: $('#gmap-lang').value || 'en',
          categories: $('#gmap-categories').value || undefined,
          exactMatch: $('#gmap-exact-match').value === 'true',
          minRating: $('#gmap-min-rating').value ? parseFloat($('#gmap-min-rating').value) : undefined,
          websiteFilter: $('#gmap-website-filter').value !== 'all' ? $('#gmap-website-filter').value : undefined,
          skipClosed: $('#gmap-skip-closed').checked
        };
        const { error } = await API.startScrape('google_maps', payload);
        
        btnStartGmap.disabled = false;
        btnStartGmap.innerHTML = '▶ Start';

        if (error) {
          showToast(`Failed to start scrape: ${error.message || 'Unknown error'}`, 'error');
        } else {
          showToast('Local scrape started! Leads will appear soon.');
          $('#gmap-query').value = '';
          renderScrape();
        }
      });
    }

    const btnStartApollo = $('#btn-start-apollo');
    if (btnStartApollo) {
      btnStartApollo.addEventListener('click', async () => {
        btnStartApollo.disabled = true;
        btnStartApollo.innerHTML = '<div class="spinner" style="width:16px;height:16px;margin:0 auto"></div>';

        const payload = {
            "max_results": parseInt($('#apollo-max').value) || 10000,
            "funding_start_date": $('#apollo-start').value || '2020-01-01',
            "funding_end_date": $('#apollo-end').value || '2024-12-31',
            "email_status": $('#apollo-emails').value || "all",
            "websites": $('#apollo-website').value.trim() ? [$('#apollo-website').value.trim()] : undefined,
            "organization_num_employees_ranges": $('#apollo-size').value ? [$('#apollo-size').value] : undefined,
            "organization_industry_tag_ids": $('#apollo-industry').value.trim() ? [$('#apollo-industry').value.trim()] : undefined,
            "organization_keywords": $('#apollo-keywords').value.trim() ? [$('#apollo-keywords').value.trim()] : undefined,
            "revenue_range": $('#apollo-revenue').value.trim() ? [$('#apollo-revenue').value.trim()] : undefined
        };

        const { error } = await API.startScrape('apollo', payload);
        
        btnStartApollo.disabled = false;
        btnStartApollo.innerHTML = '▶ Start';

        if (error) {
          showToast(`Failed to start Apollo scrape: ${error.message || 'Unknown error'}`, 'error');
        } else {
          showToast('B2B scrape started! Leads will appear soon.');
          renderScrape();
        }
      });
    }

    const btnRefresh = $('#btn-refresh-scrapes');
    if (btnRefresh) {
      btnRefresh.addEventListener('click', () => renderScrape());
    }
  }

  // ============ Page: Campaigns ============
  async function renderCampaigns() {
    const { data: campaigns } = await API.getCampaigns();

    const main = $('#main-content');
    main.innerHTML = `
      <div class="page-header">
        <h2>Campaigns</h2>
        <div class="page-header-actions">
          <button class="btn btn-primary" id="btn-new-campaign">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            New Campaign
          </button>
        </div>
      </div>
      <div class="page-body">
        <div class="card">
          <div class="card-body" style="padding:0">
            ${(campaigns && campaigns.length > 0) ? `
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Campaign</th>
                    <th>Status</th>
                    <th>Smartlead ID</th>
                    <th>Created</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${campaigns.map(c => `
                    <tr>
                      <td><strong>${c.name}</strong></td>
                      <td><span class="badge ${badgeClass(c.status)}">${c.status}</span></td>
                      <td style="font-family:var(--font-heading);font-size:var(--font-size-sm)">${c.smartlead_campaign_id || '—'}</td>
                      <td>${formatDate(c.created_at)}</td>
                      <td>
                        <button class="btn btn-ghost btn-sm" data-view-campaign="${c.id}">View</button>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            ` : `
              <div class="empty-state">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                <h3>No campaigns yet</h3>
                <p>Upload leads first, then create your first campaign</p>
              </div>
            `}
          </div>
        </div>
      </div>
    `;

    // New campaign button
    const newCampaignBtn = $('#btn-new-campaign');
    if (newCampaignBtn) {
      newCampaignBtn.addEventListener('click', showNewCampaignModal);
    }

    // View campaign buttons
    $$('[data-view-campaign]').forEach(btn => {
      btn.addEventListener('click', () => viewCampaignDetail(btn.dataset.viewCampaign));
    });
  }

  async function showNewCampaignModal() {
    const { data: leads } = await API.getLeads();
    const leadCount = leads ? leads.length : 0;

    showModal('Launch New Campaign', `
      <div class="form-group">
        <label class="form-label">Campaign Name</label>
        <input type="text" class="form-input" id="campaign-name" placeholder="e.g., Staffing Owners - March 2026">
      </div>
      <div class="form-group">
        <label class="form-label">Leads to Include</label>
        <p style="color:var(--color-text-secondary);font-size:var(--font-size-sm);margin-bottom:var(--space-2)">
          All ${leadCount} leads in your database will be added to this campaign.
        </p>
        <p style="font-size:var(--font-size-xs);color:var(--color-text-secondary)">
          Tip: Make sure your email sequences are configured in Smartlead's UI before launching.
        </p>
      </div>
    `, `
      <button class="btn btn-outline" onclick="document.querySelector('#modal-overlay').classList.remove('active')">Cancel</button>
      <button class="btn btn-cta" id="btn-launch-campaign">Launch Campaign</button>
    `);

    setTimeout(() => {
      const launchBtn = $('#btn-launch-campaign');
      if (launchBtn) {
        launchBtn.addEventListener('click', async () => {
          const name = $('#campaign-name').value.trim();
          if (!name) { showToast('Please enter a campaign name', 'error'); return; }

          launchBtn.disabled = true;
          launchBtn.innerHTML = '<div class="spinner" style="width:16px;height:16px"></div> Launching...';

          const leadIds = (leads || []).map(l => l.id);
          const { data, error } = await API.launchCampaign(name, leadIds);

          hideModal();

          if (error) {
            showToast(`Failed to launch: ${error.message || 'Unknown error'}`, 'error');
          } else {
            showToast(`Campaign "${name}" launched with ${data.leads_pushed} leads!`);
            renderCampaigns();
          }
        });
      }
    }, 100);
  }

  async function viewCampaignDetail(campaignId) {
    const { campaign, leads } = await API.getCampaignWithLeads(campaignId);
    if (!campaign) return;

    const main = $('#main-content');
    main.innerHTML = `
      <div class="page-header">
        <div style="display:flex;align-items:center;gap:var(--space-4)">
          <button class="btn btn-ghost" id="btn-back-campaigns">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
          </button>
          <div>
            <h2>${campaign.name}</h2>
            <span class="badge ${badgeClass(campaign.status)}">${campaign.status}</span>
          </div>
        </div>
      </div>
      <div class="page-body">
        <div class="stat-grid">
          <div class="stat-card">
            <div class="stat-card-label">Total Leads</div>
            <div class="stat-card-value">${leads.length}</div>
          </div>
          <div class="stat-card">
            <div class="stat-card-label">Opens</div>
            <div class="stat-card-value">${leads.reduce((s,l) => s + (l.open_count||0), 0)}</div>
          </div>
          <div class="stat-card">
            <div class="stat-card-label">Replies</div>
            <div class="stat-card-value">${leads.reduce((s,l) => s + (l.reply_count||0), 0)}</div>
          </div>
          <div class="stat-card">
            <div class="stat-card-label">Clicks</div>
            <div class="stat-card-value">${leads.reduce((s,l) => s + (l.click_count||0), 0)}</div>
          </div>
        </div>
        <div class="card">
          <div class="card-header">
            <h3>Campaign Leads</h3>
          </div>
          <div class="card-body" style="padding:0">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Company</th>
                  <th>Status</th>
                  <th>Category</th>
                  <th>Opens</th>
                  <th>Clicks</th>
                  <th>Replies</th>
                </tr>
              </thead>
              <tbody>
                ${leads.map(cl => `
                  <tr>
                    <td><strong>${cl.lead?.first_name || ''} ${cl.lead?.last_name || ''}</strong><br><span style="color:var(--color-text-secondary);font-size:var(--font-size-xs)">${cl.lead?.email || ''}</span></td>
                    <td>${cl.lead?.company_name || '—'}</td>
                    <td><span class="badge ${badgeClass(cl.smartlead_status)}">${cl.smartlead_status || '—'}</span></td>
                    <td>${cl.category ? `<span class="badge ${badgeClass(cl.category)}">${cl.category}</span>` : '—'}</td>
                    <td>${cl.open_count || 0}</td>
                    <td>${cl.click_count || 0}</td>
                    <td>${cl.reply_count || 0}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    $('#btn-back-campaigns').addEventListener('click', () => renderCampaigns());
  }

  // ============ Page: Leads ============
  async function renderLeads() {
    const { data: leads } = await API.getLeads();

    const main = $('#main-content');
    main.innerHTML = `
      <div class="page-header">
        <h2>Leads</h2>
        <div class="page-header-actions">
          <span style="color:var(--color-text-secondary);font-size:var(--font-size-sm)">${(leads||[]).length} leads</span>
        </div>
      </div>
      <div class="page-body">
        <div class="filters-bar">
          <div class="search-bar" style="flex:1;max-width:360px">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="text" class="form-input" id="lead-search" placeholder="Search by email, name, or company..." style="padding-left:40px">
          </div>
        </div>
        <div class="card">
          <div class="card-body" style="padding:0">
            <div id="leads-table-container">
              ${renderLeadsTable(leads || [])}
            </div>
          </div>
        </div>
      </div>
    `;

    // Search handler with debounce
    let searchTimeout;
    const searchInput = $('#lead-search');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(async () => {
          const query = searchInput.value.trim();
          const { data } = await API.getLeads(query);
          $('#leads-table-container').innerHTML = renderLeadsTable(data || []);
          attachLeadRowHandlers();
        }, 300);
      });
    }

    attachLeadRowHandlers();
  }

  function renderLeadsTable(leads) {
    if (leads.length === 0) {
      return `<div class="empty-state"><h3>No leads found</h3><p>Upload a CSV to add leads to the system</p></div>`;
    }

    return `
      <table class="data-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Company</th>
            <th>Title</th>
            <th>Location</th>
            <th>Added</th>
          </tr>
        </thead>
        <tbody>
          ${leads.slice(0, 100).map(l => `
            <tr style="cursor:pointer" data-lead-detail="${l.id}">
              <td><strong>${l.first_name || ''} ${l.last_name || ''}</strong></td>
              <td style="font-family:var(--font-heading);font-size:var(--font-size-xs)">${l.email}</td>
              <td>${l.company_name || '—'}</td>
              <td>${l.job_title || '—'}</td>
              <td>${l.location || '—'}</td>
              <td>${formatDate(l.created_at)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  function attachLeadRowHandlers() {
    $$('[data-lead-detail]').forEach(row => {
      row.addEventListener('click', () => viewLeadDetail(row.dataset.leadDetail));
    });
  }

  async function viewLeadDetail(leadId) {
    const { lead, campaigns } = await API.getLeadDetail(leadId);
    if (!lead) return;

    showModal(`${lead.first_name || ''} ${lead.last_name || ''}`, `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--space-4);font-size:var(--font-size-sm)">
        <div><strong>Email:</strong> ${lead.email}</div>
        <div><strong>Phone:</strong> ${lead.phone_number || '—'}</div>
        <div><strong>Company:</strong> ${lead.company_name || '—'}</div>
        <div><strong>Title:</strong> ${lead.job_title || '—'}</div>
        <div><strong>Industry:</strong> ${lead.industry || '—'}</div>
        <div><strong>Location:</strong> ${lead.location || '—'}</div>
        <div><strong>Company Size:</strong> ${lead.company_size || '—'}</div>
        <div><strong>Revenue:</strong> ${lead.company_revenue || '—'}</div>
        <div style="grid-column:1/3"><strong>LinkedIn:</strong> ${lead.linkedin_profile ? `<a href="${lead.linkedin_profile}" target="_blank">${lead.linkedin_profile}</a>` : '—'}</div>
        <div style="grid-column:1/3"><strong>Headline:</strong> ${lead.headline || '—'}</div>
      </div>
      ${campaigns.length > 0 ? `
        <h4 style="margin-top:var(--space-6);margin-bottom:var(--space-3);font-family:var(--font-heading);font-size:var(--font-size-sm)">Campaign History</h4>
        <table class="data-table" style="font-size:var(--font-size-xs)">
          <thead><tr><th>Campaign</th><th>Status</th><th>Opens</th><th>Replies</th></tr></thead>
          <tbody>
            ${campaigns.map(cl => `
              <tr>
                <td>${cl.campaign?.name || '—'}</td>
                <td><span class="badge ${badgeClass(cl.smartlead_status)}">${cl.smartlead_status || '—'}</span></td>
                <td>${cl.open_count || 0}</td>
                <td>${cl.reply_count || 0}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      ` : '<p style="margin-top:var(--space-4);color:var(--color-text-secondary);font-size:var(--font-size-sm)">Not in any campaigns yet.</p>'}
    `, `<button class="btn btn-outline" onclick="document.querySelector('#modal-overlay').classList.remove('active')">Close</button>`);
  }

  // ============ Page: Analytics ============
  async function renderAnalytics() {
    const data = await API.getAnalytics();

    const main = $('#main-content');
    main.innerHTML = `
      <div class="page-header">
        <h2>Analytics</h2>
        <div class="page-header-actions">
          <button class="btn btn-outline btn-sm" id="btn-sync-analytics">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/></svg>
            Sync Now
          </button>
        </div>
      </div>
      <div class="page-body">
        <!-- Lead Funnel -->
        <div class="card" style="margin-bottom:var(--space-8)">
          <div class="card-header">
            <h3>Lead Funnel</h3>
          </div>
          <div class="card-body">
            ${renderFunnel(data.funnel)}
          </div>
        </div>

        <div class="grid-2">
          <!-- Time series chart -->
          <div class="card">
            <div class="card-header">
              <h3>Daily Activity</h3>
            </div>
            <div class="card-body">
              <div class="chart-container">
                <canvas id="chart-daily"></canvas>
              </div>
            </div>
          </div>

          <!-- Campaign comparison -->
          <div class="card">
            <div class="card-header">
              <h3>Campaign Performance</h3>
            </div>
            <div class="card-body">
              <div class="chart-container">
                <canvas id="chart-campaigns"></canvas>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Render charts
    renderDailyChart(data.analytics);
    renderCampaignChart(data.campaigns);

    // Sync button
    const syncBtn = $('#btn-sync-analytics');
    if (syncBtn) {
      syncBtn.addEventListener('click', async () => {
        syncBtn.disabled = true;
        syncBtn.innerHTML = '<div class="spinner" style="width:14px;height:14px"></div> Syncing...';
        const { data: result, error } = await callFunction('sync-analytics');
        if (error) {
          showToast('Sync failed', 'error');
        } else {
          showToast(`Synced ${result?.synced_campaigns || 0} campaigns`);
          renderAnalytics();
        }
      });
    }
  }

  function renderFunnel(funnel) {
    const stages = [
      { label: 'Total Leads', count: funnel.total, color: '#2563EB' },
      { label: 'Reached', count: funnel.reached, color: '#3B82F6' },
      { label: 'Opened', count: funnel.opened, color: '#10B981' },
      { label: 'Replied', count: funnel.replied, color: '#F59E0B' },
      { label: 'Interested', count: funnel.interested, color: '#8B5CF6' },
      { label: 'Meeting Booked', count: funnel.meeting, color: '#F97316' },
    ];

    const maxCount = Math.max(stages[0].count, 1);

    return stages.map(s => {
      const width = Math.max((s.count / maxCount) * 100, 8);
      return `
        <div class="funnel-stage">
          <div class="funnel-label">${s.label}</div>
          <div class="funnel-bar" style="width:${width}%;background:${s.color}">${s.count}</div>
          <div class="funnel-count">${maxCount > 0 ? Math.round((s.count / maxCount) * 100) : 0}%</div>
        </div>
      `;
    }).join('');
  }

  function renderDailyChart(analytics) {
    const canvas = document.getElementById('chart-daily');
    if (!canvas || !analytics || analytics.length === 0) return;

    // Group by date
    const dateMap = {};
    analytics.forEach(a => {
      if (!dateMap[a.date]) dateMap[a.date] = { sent: 0, opens: 0, replies: 0 };
      dateMap[a.date].sent += a.sent_count || 0;
      dateMap[a.date].opens += a.open_count || 0;
      dateMap[a.date].replies += a.reply_count || 0;
    });

    const dates = Object.keys(dateMap).sort();
    const chartData = {
      labels: dates.map(d => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })),
      datasets: [
        { label: 'Sent', data: dates.map(d => dateMap[d].sent), borderColor: '#2563EB', backgroundColor: 'rgba(37,99,235,0.1)', fill: true, tension: 0.4 },
        { label: 'Opens', data: dates.map(d => dateMap[d].opens), borderColor: '#10B981', backgroundColor: 'rgba(16,185,129,0.1)', fill: true, tension: 0.4 },
        { label: 'Replies', data: dates.map(d => dateMap[d].replies), borderColor: '#F97316', backgroundColor: 'rgba(249,115,22,0.1)', fill: true, tension: 0.4 },
      ]
    };

    charts.daily = new Chart(canvas, {
      type: 'line',
      data: chartData,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'top', labels: { font: { family: "'Fira Sans'" }, usePointStyle: true } } },
        scales: {
          x: { grid: { display: false }, ticks: { font: { family: "'Fira Sans'", size: 11 } } },
          y: { beginAtZero: true, ticks: { font: { family: "'Fira Code'", size: 11 } } }
        }
      }
    });
  }

  function renderCampaignChart(campaigns) {
    const canvas = document.getElementById('chart-campaigns');
    if (!canvas || !campaigns || campaigns.length === 0) return;

    const activeCampaigns = campaigns.filter(c => c.totals.sent > 0);
    if (activeCampaigns.length === 0) return;

    charts.campaigns = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: activeCampaigns.map(c => c.name.length > 20 ? c.name.slice(0, 20) + '...' : c.name),
        datasets: [
          { label: 'Sent', data: activeCampaigns.map(c => c.totals.sent), backgroundColor: '#2563EB' },
          { label: 'Opens', data: activeCampaigns.map(c => c.totals.opens), backgroundColor: '#10B981' },
          { label: 'Replies', data: activeCampaigns.map(c => c.totals.replies), backgroundColor: '#F97316' },
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'top', labels: { font: { family: "'Fira Sans'" }, usePointStyle: true } } },
        scales: {
          x: { grid: { display: false }, ticks: { font: { family: "'Fira Sans'", size: 11 } } },
          y: { beginAtZero: true, ticks: { font: { family: "'Fira Code'", size: 11 } } }
        }
      }
    });
  }

  // ============ Init ============
  function init() {
    // Navigation
    $$('.nav-item[data-page]').forEach(item => {
      item.addEventListener('click', () => navigateTo(item.dataset.page));
    });

    // Theme toggle
    const themeToggle = $('#theme-toggle');
    if (themeToggle) {
      themeToggle.addEventListener('click', () => {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        document.documentElement.setAttribute('data-theme', isDark ? 'light' : 'dark');
        themeToggle.querySelector('span') || (themeToggle.childNodes[1].textContent = isDark ? ' Dark Mode' : ' Light Mode');
        localStorage.setItem('theme', isDark ? 'light' : 'dark');
      });

      // Load saved theme
      const saved = localStorage.getItem('theme');
      if (saved) document.documentElement.setAttribute('data-theme', saved);
    }

    // Modal close
    const modalClose = $('#modal-close');
    if (modalClose) modalClose.addEventListener('click', hideModal);
    const modalOverlay = $('#modal-overlay');
    if (modalOverlay) modalOverlay.addEventListener('click', (e) => {
      if (e.target === modalOverlay) hideModal();
    });

    // Mobile menu
    const mobileBtn = $('#mobile-menu-btn');
    const sidebar = $('#sidebar');
    if (mobileBtn && sidebar) {
      const mq = window.matchMedia('(max-width: 768px)');
      function handleMQ(e) {
        mobileBtn.style.display = e.matches ? 'flex' : 'none';
        if (!e.matches) sidebar.classList.remove('open');
      }
      mq.addEventListener('change', handleMQ);
      handleMQ(mq);

      mobileBtn.addEventListener('click', () => sidebar.classList.toggle('open'));
    }

    // Load initial page
    navigateTo('dashboard');
  }

  // Start
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
