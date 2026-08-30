// MahaSetu SPA JS Controller

let currentCitizen = null;
let currentScenario = 1;
let currentEditAttribute = null; // 'name' or 'address' or 'phone'
let currentTransactionId = null;
let activeConflictTaskId = null;
let activeConflictChoice = null;

// Tab Routing
function switchTab(tabId) {
  document.querySelectorAll('.tab-panel').forEach(panel => panel.classList.add('hidden'));
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.remove('bg-saffron-500', 'text-white');
    btn.classList.add('text-gray-300', 'hover:text-white', 'hover:bg-navy-800');
  });

  const targetPanel = document.getElementById(`panel-${tabId}`);
  const targetBtn = document.getElementById(`tab-${tabId}`);
  if (targetPanel && targetBtn) {
    targetPanel.classList.remove('hidden');
    targetBtn.classList.add('bg-saffron-500', 'text-white');
    targetBtn.classList.remove('text-gray-300', 'hover:text-white', 'hover:bg-navy-800');
  }

  // Refresh data on tab activation
  if (tabId === 'citizen' && currentCitizen) {
    loadCitizenProfile();
  } else if (tabId === 'admin') {
    loadAdminDashboard();
  }
}

// Scenario Reset & Guide Configuration
function triggerScenarioReset(scenarioId) {
  currentScenario = scenarioId;
  
  // Set badge
  const badges = {
    1: "Scenario 1 (Normal Mode)",
    2: "Scenario 2 (Conflict Mode)",
    3: "Scenario 3 (Failover Mode)"
  };
  document.getElementById('current-scenario-badge').innerText = badges[scenarioId];
  
  // Call backend reset
  fetch('/api/scenario/reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scenario: scenarioId })
  })
  .then(res => res.json())
  .then(data => {
    configureScenarioGuide(scenarioId);
    // Reset wizard
    cancelWizard();
    // Clear user session to force re-login for clean state demonstration
    currentCitizen = null;
    document.getElementById('citizen-auth').classList.remove('hidden');
    document.getElementById('citizen-hub').classList.add('hidden');
    
    // Switch to scenarios overview tab for a moment or directly notify
    alert(`Ecosystem initialized for Scenario ${scenarioId}. Click the tabs or follow the Execution Guide!`);
  });
}

function configureScenarioGuide(scenarioId) {
  const guide = document.getElementById('guide-content');
  let content = "";
  
  if (scenarioId === 1) {
    content = `
      <div class="space-y-3">
        <h3 class="font-bold text-saffron-500 uppercase text-xs tracking-wider">Step-by-step: Successful Sync</h3>
        <p>This flow demonstrates automatic attribute propagation under healthy network conditions.</p>
        <ol class="list-decimal pl-4 space-y-2 text-xs text-gray-300">
          <li>Switch to the <strong>Citizen Portal</strong> tab and log in using the pre-filled ID <code class="bg-navy-900 px-1 py-0.5 rounded">MH-9827-2026</code>.</li>
          <li>In the profile overview, click <strong>"Update Name"</strong>.</li>
          <li>Enter a new name (e.g., <code class="bg-navy-900 px-1 py-0.5 rounded">Vishnu Vardhan</code>) and click <strong>Verify & Validate</strong>. Watch the Policy Engine run checks.</li>
          <li>Click <strong>Check Dependencies</strong>. The system automatically detects all 6 connected departments that use Name.</li>
          <li>Toggle off consent for one department if you want to test granular control, then click <strong>Preview Data Mappings</strong>. Observe the Common Data Model schema translation.</li>
          <li>Click <strong>Execute Interoperable Sync</strong> to trigger the live mock API requests and see all target systems update in real-time!</li>
        </ol>
      </div>
    `;
  } else if (scenarioId === 2) {
    content = `
      <div class="space-y-3">
        <h3 class="font-bold text-saffron-500 uppercase text-xs tracking-wider">Step-by-step: Conflict Resolution</h3>
        <p>Shows how the system detects database transcription mismatches and alerts administrators.</p>
        <ol class="list-decimal pl-4 space-y-2 text-xs text-gray-300">
          <li>Log in to the <strong>Citizen Portal</strong>. Notice that the Transport department database shows <span class="text-red-400 font-bold">"Vishnu Kumer"</span>, creating a mismatch with MahaSetu's registry <span class="text-green-400 font-bold">"Vishnu Kumar"</span>.</li>
          <li>Switch to the <strong>Admin Dashboard</strong>. You will see <span class="text-saffron-500 font-bold">1 active conflict</span> and a verification task.</li>
          <li>In the right-hand panel, locate the conflict and click <strong>"Resolve Mismatch"</strong>.</li>
          <li>In the modal, review the difference and select <strong>"Overwrite Dept with MahaSetu Value"</strong>.</li>
          <li>Check the Audit Trail below to confirm the automatic correction log and verify the Citizen Portal grid updates!</li>
        </ol>
      </div>
    `;
  } else if (scenarioId === 3) {
    content = `
      <div class="space-y-3">
        <h3 class="font-bold text-saffron-500 uppercase text-xs tracking-wider">Step-by-step: Failover & Retry Queue</h3>
        <p>Demonstrates how updates are cached in a persistent retry queue when a department API goes offline.</p>
        <ol class="list-decimal pl-4 space-y-2 text-xs text-gray-300">
          <li>Log in to the <strong>Citizen Portal</strong>. Note that Transport API is offline (indicated in red).</li>
          <li>Click <strong>"Update Address"</strong>. Enter a new address (e.g., <code class="bg-navy-900 px-1 py-0.5 rounded">204, Regent Tower, Pune 411001</code>) and complete the steps to execute.</li>
          <li>Observe the status: online departments succeed, while Transport fails with <strong>HTTP 503</strong> and enters the <strong>Retry Queue</strong>.</li>
          <li>Switch to the <strong>Admin Dashboard</strong>. Note that the "Retry Queue" count is now 1.</li>
          <li>Toggle the Transport RTO API back to <strong>ONLINE</strong> in the Control Panel.</li>
          <li>Wait 5-10 seconds. The background worker picks up the transaction, successfully posts it, updates the Audit Ledger, and removes it from the queue!</li>
        </ol>
      </div>
    `;
  }
  
  guide.innerHTML = content;
  lucide.createIcons();
}

// ---------------- CITIZEN PORTAL CONTROLLER ----------------

function handleCitizenLogin(e) {
  e.preventDefault();
  const citizenId = document.getElementById('citizen-id-input').value;
  
  if (!citizenId.trim()) {
    alert("Please enter a valid MahaSetu ID.");
    return;
  }
  
  loadCitizenProfile();
}

function loadCitizenProfile() {
  fetch('/api/citizen/profile')
    .then(res => res.json())
    .then(data => {
      if (data.error) {
        alert(data.error);
        return;
      }
      
      currentCitizen = data;
      
      // Update details
      document.getElementById('citizen-profile-name').innerText = data.name;
      document.getElementById('citizen-profile-id').innerText = `ID: ${data.citizen_id}`;
      document.getElementById('citizen-profile-address').innerText = data.address;
      document.getElementById('citizen-profile-phone').innerText = data.phone;
      document.getElementById('citizen-profile-dob').innerText = data.dob;
      document.getElementById('citizen-profile-email').innerText = data.email;
      
      // Render Federated Grid
      renderFederatedGrid(data.department_data);
      
      // Toggle views
      document.getElementById('citizen-auth').classList.add('hidden');
      document.getElementById('citizen-hub').classList.remove('hidden');
      
      // Update Citizen logs list
      loadCitizenLogs();
    });
}

function renderFederatedGrid(deptData) {
  const grid = document.getElementById('federated-depts-grid');
  grid.innerHTML = "";
  
  // Fetch department health states dynamically
  fetch('/api/admin/dashboard')
    .then(res => res.json())
    .then(dashboardData => {
      const deptsStatus = {};
      dashboardData.departments.forEach(d => {
        deptsStatus[d.id] = d.status;
      });
      
      Object.keys(deptData).forEach(deptId => {
        const item = deptData[deptId];
        const record = item.records;
        const status = deptsStatus[deptId] || 'ONLINE';
        
        let recordContent = "";
        
        // Show customized records depending on department schema
        if (deptId === 'identity') {
          recordContent = `
            <div class="flex justify-between"><span>Full Name:</span> <span class="font-semibold text-gray-700">${record.fullname || '—'}</span></div>
            <div class="flex justify-between mt-1"><span>Aadhaar:</span> <span class="font-mono">${record.aadhaar_no || '—'}</span></div>
            <div class="mt-1 text-[11px] text-gray-500 overflow-hidden text-ellipsis whitespace-nowrap">Addr: ${record.current_address || '—'}</div>
          `;
        } else if (deptId === 'pan') {
          recordContent = `
            <div class="flex justify-between"><span>Taxpayer:</span> <span class="font-semibold text-gray-700">${record.taxpayer_name || '—'}</span></div>
            <div class="flex justify-between mt-1"><span>PAN No:</span> <span class="font-mono">${record.pan_no || '—'}</span></div>
            <div class="mt-1 text-[11px] text-gray-500 overflow-hidden text-ellipsis whitespace-nowrap">Addr: ${record.taxpayer_address || '—'}</div>
          `;
        } else if (deptId === 'revenue') {
          recordContent = `
            <div class="flex justify-between"><span>Landowner:</span> <span class="font-semibold text-gray-700">${record.landowner_name || '—'}</span></div>
            <div class="flex justify-between mt-1"><span>Survey No:</span> <span class="font-mono">${record.survey_no || '—'}</span></div>
            <div class="mt-1 text-[11px] text-gray-500 overflow-hidden text-ellipsis whitespace-nowrap">Property Addr: ${record.property_address || '—'}</div>
          `;
        } else if (deptId === 'transport') {
          // Highlight typo conflict if Scenario 2
          const isConflict = record.driver_name !== currentCitizen.name;
          const highlightClass = isConflict ? 'text-red-600 bg-red-50 px-1 py-0.5 rounded font-bold' : 'font-semibold text-gray-700';
          
          recordContent = `
            <div class="flex justify-between items-center">
              <span>Driver Name:</span> 
              <span class="${highlightClass}">
                ${record.driver_name || '—'}
                ${isConflict ? ' <i data-lucide="alert-triangle" class="inline w-3 h-3 text-red-500"></i>' : ''}
              </span>
            </div>
            <div class="flex justify-between mt-1"><span>DL License:</span> <span class="font-mono">${record.dl_no || '—'}</span></div>
            <div class="mt-1 text-[11px] text-gray-500 overflow-hidden text-ellipsis whitespace-nowrap">Lic Addr: ${record.licence_address || '—'}</div>
          `;
        } else if (deptId === 'municipal') {
          recordContent = `
            <div class="flex justify-between"><span>Owner Name:</span> <span class="font-semibold text-gray-700">${record.owner_name || '—'}</span></div>
            <div class="flex justify-between mt-1"><span>Tax Due:</span> <span class="font-mono text-green-600">₹${record.tax_due}</span></div>
            <div class="mt-1 text-[11px] text-gray-500 overflow-hidden text-ellipsis whitespace-nowrap">Addr: ${record.property_address || '—'}</div>
          `;
        } else if (deptId === 'welfare') {
          recordContent = `
            <div class="flex justify-between"><span>Beneficiary:</span> <span class="font-semibold text-gray-700">${record.beneficiary_name || '—'}</span></div>
            <div class="flex justify-between mt-1"><span>Scheme:</span> <span class="text-xs text-saffron-500 font-semibold">${record.subsidy_type || '—'}</span></div>
            <div class="mt-1 text-[11px] text-gray-500 overflow-hidden text-ellipsis whitespace-nowrap">Addr: ${record.benefit_address || '—'}</div>
          `;
        } else {
          // Dynamic rendering for onboarded department
          const fields = Object.keys(record);
          recordContent = fields.slice(0, 3).map(f => {
            return `<div class="flex justify-between text-xs"><span>${f}:</span> <span class="font-semibold text-gray-700">${record[f]}</span></div>`;
          }).join("");
        }

        const card = document.createElement('div');
        card.className = `border rounded-xl p-4 transition-all duration-300 ${status === 'OFFLINE' ? 'bg-red-50 border-red-200' : 'bg-gray-50 border-gray-100 hover:border-gray-300'}`;
        card.innerHTML = `
          <div class="flex items-center justify-between border-b border-gray-200 pb-2 mb-2.5">
            <span class="font-bold text-xs text-navy-800">${item.name}</span>
            <span class="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full ${status === 'OFFLINE' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}">
              ${status === 'OFFLINE' ? 'Offline' : 'Online'}
            </span>
          </div>
          <div class="text-xs space-y-1 text-gray-500">
            ${recordContent}
          </div>
        `;
        grid.appendChild(card);
      });
      lucide.createIcons();
    });
}

function loadCitizenLogs() {
  fetch('/api/admin/dashboard')
    .then(res => res.json())
    .then(data => {
      const container = document.getElementById('citizen-notification-list');
      container.innerHTML = "";
      
      // Filter logs for updates related directly to this citizen profile updates
      const citizenLogs = data.audit_logs.filter(log => 
        log.details.includes("Vishnu") || log.details.includes("sync") || log.details.includes("transaction")
      );
      
      if (citizenLogs.length === 0) {
        container.innerHTML = `<div class="text-gray-400 italic">No sync logs found.</div>`;
        return;
      }
      
      citizenLogs.forEach(log => {
        const item = document.createElement('div');
        item.className = "p-2 bg-gray-50 border border-gray-100 rounded text-xs space-y-1";
        item.innerHTML = `
          <div class="flex justify-between text-[9px] text-gray-400 font-semibold">
            <span>${log.timestamp}</span>
            <span class="text-saffron-500 uppercase">${log.component}</span>
          </div>
          <p class="text-gray-700">${log.details}</p>
        `;
        container.appendChild(item);
      });
    });
}

// ---------------- INTEROP WIZARD FLOW ----------------

function startAttributeChange(attribute) {
  currentEditAttribute = attribute;
  
  // Set placeholder label based on attribute
  const labelMap = {
    'name': 'New Verified Name (e.g. Vishnu Vardhan)',
    'address': 'New Permanent Address (must contain 6-digit PIN)',
    'phone': 'New Mobile Number (10 digits)'
  };
  document.getElementById('wizard-input-label').innerText = labelMap[attribute];
  
  const currentVal = currentCitizen[attribute];
  document.getElementById('wizard-input-field').value = currentVal;
  
  // Reset Wizard steps styling
  resetWizardSteps(1);
  
  // Toggle wizard view
  document.getElementById('interop-wizard').classList.remove('hidden');
  document.getElementById('interop-wizard').scrollIntoView({ behavior: 'smooth' });
}

function resetWizardSteps(activeStep) {
  // Hide all panels
  document.querySelectorAll('.step-panel').forEach(p => p.classList.add('hidden'));
  document.getElementById(`wizard-step-panel-${activeStep}`).classList.remove('hidden');
  
  // Reset lines & dots
  for (let i = 1; i <= 5; i++) {
    const dot = document.getElementById(`step-dot-${i}`);
    if (!dot) continue;
    
    if (i < activeStep) {
      dot.className = "w-8 h-8 rounded-full bg-green-500 text-white flex items-center justify-center font-bold text-xs";
      dot.innerHTML = `<i data-lucide="check" class="w-4 h-4"></i>`;
    } else if (i === activeStep) {
      dot.className = "w-8 h-8 rounded-full bg-saffron-500 text-white flex items-center justify-center font-bold text-xs";
      dot.innerHTML = `${i}`;
    } else {
      dot.className = "w-8 h-8 rounded-full bg-gray-200 text-gray-500 flex items-center justify-center font-bold text-xs";
      dot.innerHTML = `${i}`;
    }
  }
  
  for (let i = 1; i <= 4; i++) {
    const line = document.getElementById(`step-line-${i}`);
    if (!line) continue;
    if (i < activeStep) {
      line.className = "wizard-step-line completed";
    } else {
      line.className = "wizard-step-line";
    }
  }
  lucide.createIcons();
}

function cancelWizard() {
  document.getElementById('interop-wizard').classList.add('hidden');
  currentEditAttribute = null;
}

// STEP 1 -> STEP 2: Policy Validation
function goToWizardStep2() {
  const newVal = document.getElementById('wizard-input-field').value;
  
  fetch('/api/gateway/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ attribute: currentEditAttribute, value: newVal })
  })
  .then(res => res.json())
  .then(data => {
    const formatRule = document.getElementById('policy-rule-format');
    const constRule = document.getElementById('policy-rule-const');
    const msgBox = document.getElementById('policy-engine-msg');
    const nextBtn = document.getElementById('policy-next-btn');
    
    if (data.valid) {
      formatRule.className = "flex items-center text-green-600 font-semibold";
      formatRule.innerHTML = `<i data-lucide="check-circle-2" class="w-4 h-4 mr-1"></i> Pass`;
      constRule.className = "flex items-center text-green-600 font-semibold";
      constRule.innerHTML = `<i data-lucide="check-circle-2" class="w-4 h-4 mr-1"></i> Pass`;
      msgBox.className = "text-xs text-green-600 bg-green-50 p-2.5 rounded border border-green-100 font-medium mt-2";
      msgBox.innerText = data.message;
      nextBtn.classList.remove('hidden');
    } else {
      formatRule.className = "flex items-center text-red-600 font-semibold";
      formatRule.innerHTML = `<i data-lucide="x-circle" class="w-4 h-4 mr-1"></i> Fail`;
      constRule.className = "flex items-center text-red-600 font-semibold";
      constRule.innerHTML = `<i data-lucide="x-circle" class="w-4 h-4 mr-1"></i> Fail`;
      msgBox.className = "text-xs text-red-600 bg-red-50 p-2.5 rounded border border-red-100 font-medium mt-2";
      msgBox.innerText = data.message;
      nextBtn.classList.add('hidden'); // Block progress if policy validation fails
    }
    
    resetWizardSteps(2);
  });
}

function goToWizardStep1() {
  resetWizardSteps(1);
}

// STEP 2 -> STEP 3: Dependency Detection & Consent
function goToWizardStep3() {
  fetch(`/api/gateway/dependencies?attribute=${currentEditAttribute}`)
    .then(res => res.json())
    .then(data => {
      const container = document.getElementById('consent-departments-list');
      container.innerHTML = "";
      
      if (data.length === 0) {
        container.innerHTML = `<div class="text-gray-400 italic text-xs">No dependent department systems registered for this attribute.</div>`;
        return;
      }
      
      data.forEach(dept => {
        const item = document.createElement('div');
        item.className = "flex items-center justify-between p-3 bg-gray-50 border border-gray-100 rounded-lg hover:bg-gray-100 transition";
        item.innerHTML = `
          <div class="flex items-center space-x-3">
            <input type="checkbox" id="consent-${dept.id}" value="${dept.id}" checked class="w-4.5 h-4.5 text-saffron-500 border-gray-300 rounded focus:ring-saffron-500">
            <div>
              <span class="font-bold text-xs text-navy-800 block">${dept.name}</span>
              <span class="text-[10px] text-gray-500">Listens on field: <code class="bg-gray-200 px-1 py-0.5 rounded font-mono font-bold">${dept.mapped_field}</code></span>
            </div>
          </div>
          <span class="text-[9px] uppercase font-bold text-gray-400">Trigger: Real-time Update</span>
        `;
        container.appendChild(item);
      });
      
      resetWizardSteps(3);
    });
}

// STEP 3 -> STEP 4: Common Data Model Translation Mapping
function goToWizardStep4() {
  // Get checked consents
  const consentedDepts = [];
  document.querySelectorAll('#consent-departments-list input[type="checkbox"]:checked').forEach(cb => {
    consentedDepts.push(cb.value);
  });
  
  if (consentedDepts.length === 0) {
    alert("Please select at least one department registry to synchronize.");
    return;
  }
  
  const newVal = document.getElementById('wizard-input-field').value;
  
  fetch(`/api/gateway/dependencies?attribute=${currentEditAttribute}`)
    .then(res => res.json())
    .then(data => {
      const tbody = document.getElementById('cdm-preview-table-body');
      tbody.innerHTML = "";
      
      data.forEach(dept => {
        if (!consentedDepts.includes(dept.id)) return;
        
        const row = document.createElement('tr');
        row.innerHTML = `
          <td class="px-4 py-2 font-bold text-navy-800">${dept.name}</td>
          <td class="px-4 py-2 font-mono text-gray-500">MahaSetu.${currentEditAttribute}</td>
          <td class="px-4 py-2 font-mono text-saffron-500 font-bold">${dept.mapped_field}</td>
          <td class="px-4 py-2 font-semibold text-gray-700 max-w-xs overflow-hidden text-ellipsis whitespace-nowrap">${newVal}</td>
        `;
        tbody.appendChild(row);
      });
      
      resetWizardSteps(4);
    });
}

// STEP 4 -> STEP 5: Execution Synchronization
function executeSynchronization() {
  const newVal = document.getElementById('wizard-input-field').value;
  
  const consentedDepts = [];
  document.querySelectorAll('#consent-departments-list input[type="checkbox"]:checked').forEach(cb => {
    consentedDepts.push(cb.value);
  });
  
  // Render loading items immediately
  const progressList = document.getElementById('sync-execution-progress-list');
  progressList.innerHTML = "";
  
  consentedDepts.forEach(deptId => {
    const item = document.createElement('div');
    item.id = `sync-status-row-${deptId}`;
    item.className = "flex items-center justify-between p-3.5 bg-gray-50 border border-gray-100 rounded-lg";
    item.innerHTML = `
      <span class="font-semibold text-xs text-navy-800" id="sync-status-row-name-${deptId}">Contacting Department ${deptId}...</span>
      <div class="flex items-center space-x-2">
        <span class="text-[10px] text-gray-400 font-bold uppercase">Pending</span>
        <div class="spinner"></div>
      </div>
    `;
    progressList.appendChild(item);
  });
  
  resetWizardSteps(5);
  
  // Trigger Backend synchronizer
  fetch('/api/gateway/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      attribute: currentEditAttribute,
      value: newVal,
      consent: consentedDepts
    })
  })
  .then(res => res.json())
  .then(data => {
    // Process responses with random delay simulation per row to give visual gateway orchestration effect
    let delay = 300;
    
    data.details.forEach(item => {
      setTimeout(() => {
        const row = document.getElementById(`sync-status-row-${item.department.toLowerCase().replace(/[^a-z0-9]/g, '')}`);
        const rowName = document.getElementById(`sync-status-row-name-${item.department.toLowerCase().replace(/[^a-z0-9]/g, '')}`);
        if (!row) return;
        
        if (item.status === 'SUCCESS') {
          row.className = "flex items-center justify-between p-3.5 bg-green-50 border border-green-150 rounded-lg";
          rowName.innerText = item.department;
          row.querySelector('div').innerHTML = `
            <span class="text-[10px] text-green-700 font-bold uppercase">Synced (200 OK)</span>
            <i data-lucide="check-circle" class="w-5 h-5 text-green-500"></i>
          `;
        } else {
          row.className = "flex items-center justify-between p-3.5 bg-amber-50 border border-amber-150 rounded-lg";
          rowName.innerText = item.department;
          row.querySelector('div').innerHTML = `
            <span class="text-[10px] text-amber-700 font-bold uppercase" title="${item.error}">Queued for Retry (503)</span>
            <i data-lucide="clock" class="w-5 h-5 text-amber-500"></i>
          `;
        }
        lucide.createIcons();
      }, delay);
      delay += 500;
    });
    
    // Finalize Wizard screen header & receipt button
    setTimeout(() => {
      const headerStatus = document.getElementById('wizard-sync-header-status');
      if (data.status === 'SUCCESS') {
        headerStatus.className = "text-xs bg-green-100 text-green-800 font-semibold px-2 py-0.5 rounded";
        headerStatus.innerText = "Synchronized";
      } else {
        headerStatus.className = "text-xs bg-amber-100 text-amber-800 font-semibold px-2 py-0.5 rounded";
        headerStatus.innerText = "Partially Synced";
      }
      document.getElementById('wizard-receipt-footer').classList.remove('hidden');
    }, delay + 200);
  });
}

function closeWizardAndRefresh() {
  cancelWizard();
  loadCitizenProfile();
}


// ---------------- ADMIN DASHBOARD CONTROLLER ----------------

function loadAdminDashboard() {
  const filter = document.getElementById('audit-filter').value;
  
  fetch('/api/admin/dashboard')
    .then(res => res.json())
    .then(data => {
      // 1. Update Telemetry
      document.getElementById('telemetry-connected').innerText = data.departments.length;
      document.getElementById('telemetry-health').innerText = `${data.api_health_rate}%`;
      
      const healthIndicator = document.getElementById('telemetry-health').parentElement.querySelector('i');
      if (data.api_health_rate < 100) {
        document.getElementById('telemetry-health').className = "text-2xl font-black text-amber-600 mt-1";
        healthIndicator.className = "w-5 h-5 text-amber-400";
      } else {
        document.getElementById('telemetry-health').className = "text-2xl font-black text-green-600 mt-1";
        healthIndicator.className = "w-5 h-5 text-green-400";
      }
      
      document.getElementById('telemetry-sync-rate').innerText = `${data.success_rate}%`;
      document.getElementById('telemetry-queue').innerText = data.pending_requests;
      
      const queueColor = document.getElementById('telemetry-queue-color');
      if (data.pending_requests > 0) {
        queueColor.className = "text-2xl font-black text-amber-600 mt-1";
      } else {
        queueColor.className = "text-2xl font-black text-navy-800 mt-1";
      }
      
      document.getElementById('telemetry-conflicts').innerText = data.conflicts.length;
      const conflictsColor = document.getElementById('telemetry-conflicts-color');
      if (data.conflicts.length > 0) {
        conflictsColor.className = "text-2xl font-black text-red-600 mt-1";
      } else {
        conflictsColor.className = "text-2xl font-black text-navy-800 mt-1";
      }
      
      document.getElementById('telemetry-logs-count').innerText = data.audit_logs.length;
      
      // 2. Render Toggles control grid
      renderControlGrid(data.departments);
      
      // 3. Render Conflict Resolutions Task Panel
      renderVerificationTasks(data.verification_tasks);
      
      // 4. Render Audit Trail Logs (filtered)
      renderAuditLogs(data.audit_logs, filter);
    });
}

function renderControlGrid(depts) {
  const grid = document.getElementById('admin-toggles-grid');
  grid.innerHTML = "";
  
  depts.forEach(dept => {
    const isOnline = dept.status === 'ONLINE';
    
    const card = document.createElement('div');
    card.className = "bg-gray-50 border border-gray-200 rounded-lg p-3.5 flex items-center justify-between text-xs";
    card.innerHTML = `
      <div>
        <span class="font-bold text-navy-800 block">${dept.name}</span>
        <span class="text-[10px] text-gray-400 font-mono">ID: ${dept.id}</span>
      </div>
      <button onclick="toggleDepartmentStatus('${dept.id}')" class="px-3 py-1 rounded font-bold uppercase transition text-[10px] ${isOnline ? 'bg-green-100 text-green-800 border border-green-200 hover:bg-green-200' : 'bg-red-100 text-red-800 border border-red-200 hover:bg-red-200'}">
        ${isOnline ? 'Online' : 'Offline'}
      </button>
    `;
    grid.appendChild(card);
  });
}

function toggleDepartmentStatus(deptId) {
  fetch('/api/admin/toggle-dept', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: deptId })
  })
  .then(res => res.json())
  .then(data => {
    if (data.success) {
      loadAdminDashboard();
    }
  });
}

function renderVerificationTasks(tasks) {
  const container = document.getElementById('verification-tasks-list');
  container.innerHTML = "";
  
  if (tasks.length === 0) {
    container.innerHTML = `<div class="text-gray-400 italic text-xs">No pending verification tasks.</div>`;
    return;
  }
  
  tasks.forEach(task => {
    const item = document.createElement('div');
    item.className = "bg-red-50 border border-red-100 rounded-lg p-4 space-y-3 text-xs";
    item.innerHTML = `
      <div class="flex justify-between items-center border-b border-red-150 pb-2">
        <span class="font-bold text-navy-800 flex items-center">
          <i data-lucide="shield-alert" class="w-4 h-4 text-red-500 mr-1.5"></i>
          Identity Mismatch
        </span>
        <span class="text-[9px] bg-red-100 text-red-800 px-2 py-0.5 rounded font-bold uppercase">Field: ${task.field}</span>
      </div>
      
      <div class="space-y-1">
        <div>Registry Name: <strong class="text-gray-700">${task.mahasetu_value}</strong></div>
        <div>${task.dept_name}: <strong class="text-red-600">${task.dept_value}</strong></div>
      </div>
      
      <button onclick="openConflictModal(${task.task_id}, '${task.dept_name}', '${task.mahasetu_value}', '${task.dept_value}')" class="w-full bg-saffron-500 hover:bg-saffron-600 text-white font-bold py-1.5 rounded transition text-[11px] flex items-center justify-center">
        <i data-lucide="check" class="w-3.5 h-3.5 mr-1.5"></i> Resolve Mismatch
      </button>
    `;
    container.appendChild(item);
  });
  lucide.createIcons();
}

function renderAuditLogs(logs, filter) {
  const tbody = document.getElementById('audit-log-table-body');
  tbody.innerHTML = "";
  
  const filteredLogs = filter === 'ALL' ? logs : logs.filter(l => l.component === filter);
  
  if (filteredLogs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="px-4 py-4 text-center text-gray-400 italic">No logs match the chosen component.</td></tr>`;
    return;
  }
  
  filteredLogs.forEach(log => {
    const tr = document.createElement('tr');
    tr.className = "hover:bg-gray-50 transition";
    tr.innerHTML = `
      <td class="px-4 py-2 font-mono text-gray-400 whitespace-nowrap">${log.timestamp}</td>
      <td class="px-4 py-2"><span class="bg-gray-100 text-gray-800 px-2.5 py-0.5 rounded font-semibold text-[10px] uppercase">${log.component}</span></td>
      <td class="px-4 py-2 font-bold text-gray-700">${log.action}</td>
      <td class="px-4 py-2 text-gray-500">${log.details}</td>
    `;
    tbody.appendChild(tr);
  });
}

function clearAuditTrail() {
  if (confirm("This will clear conflict ledgers and transactions. Continue?")) {
    triggerScenarioReset(currentScenario);
  }
}

// Conflict Resolution Modal
function openConflictModal(taskId, deptName, mahasetuVal, deptVal) {
  activeConflictTaskId = taskId;
  document.getElementById('modal-dept-name').innerText = deptName;
  document.getElementById('modal-mahasetu-val').innerText = mahasetuVal;
  document.getElementById('modal-dept-val').innerText = deptVal;
  
  document.getElementById('conflict-modal').classList.remove('hidden');
}

function closeConflictModal() {
  document.getElementById('conflict-modal').classList.add('hidden');
  activeConflictTaskId = null;
}

function submitConflictResolution(choice) {
  fetch('/api/admin/resolve-conflict', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      task_id: activeConflictTaskId,
      choice: choice
    })
  })
  .then(res => res.json())
  .then(data => {
    if (data.success) {
      closeConflictModal();
      loadAdminDashboard();
      // If citizen is logged in, refresh profile
      if (currentCitizen) {
        loadCitizenProfile();
      }
    }
  });
}

// ---------------- DEPARTMENT ONBOARDING CONTROLLER ----------------

function testOnboardingSandbox() {
  const fieldsJson = document.getElementById('onboard-mapping').value;
  const recordsJson = document.getElementById('onboard-records').value;
  const consoleEl = document.getElementById('sandbox-console');
  
  consoleEl.classList.remove('hidden');
  consoleEl.innerText = "Executing Schema Integrity Validation Checks...\n";
  
  setTimeout(() => {
    try {
      const mapping = JSON.parse(fieldsJson);
      const records = JSON.parse(recordsJson);
      
      consoleEl.innerText += "✓ Validating JSON compliance formatting... OK\n";
      
      // Verify mappings map to correct records
      let mappedOk = true;
      Object.keys(mapping).forEach(key => {
        const val = mapping[key];
        if (records[val] === undefined) {
          consoleEl.innerText += `✗ CDM target field '${val}' missing in simulated database schema!\n`;
          mappedOk = false;
        } else {
          consoleEl.innerText += `✓ Schema check: MahaSetu.${key} maps to database field '${val}' [Current Value: '${records[val]}']\n`;
        }
      });
      
      if (mappedOk) {
        consoleEl.innerText += "\n[STATUS] Sandbox Schema verification successful. API is ready to connect.";
        consoleEl.className = "mt-4 p-3 bg-green-50 border border-green-200 text-green-700 rounded text-[11px] font-mono whitespace-pre-wrap";
      } else {
        consoleEl.innerText += "\n[STATUS] Sandbox verification failed. Please correct schema mapping variables.";
        consoleEl.className = "mt-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded text-[11px] font-mono whitespace-pre-wrap";
      }
    } catch(e) {
      consoleEl.innerText += `✗ Critical Parsing Error: ${e.message}`;
      consoleEl.className = "mt-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded text-[11px] font-mono whitespace-pre-wrap";
    }
  }, 800);
}

function handleOnboardSubmit(e) {
  e.preventDefault();
  
  const deptId = document.getElementById('onboard-id').value;
  const name = document.getElementById('onboard-name').value;
  const mapping = document.getElementById('onboard-mapping').value;
  const records = document.getElementById('onboard-records').value;
  
  fetch('/api/admin/onboard', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: deptId,
      name: name,
      mapping: mapping,
      initial_records: records
    })
  })
  .then(res => res.json())
  .then(data => {
    if (data.success) {
      alert(data.message);
      // Clean console
      document.getElementById('sandbox-console').classList.add('hidden');
      // Update visual diagram list in onboarding
      const mappingView = document.querySelector('#panel-onboarding .space-y-3');
      const newCard = document.createElement('div');
      newCard.className = "bg-white p-3 rounded-lg border border-gray-200 shadow-sm flex justify-between items-center text-xs";
      newCard.innerHTML = `
        <span class="font-bold text-navy-800">${name}</span>
        <span class="font-mono text-gray-500">${Object.keys(JSON.parse(mapping)).join(', ')}</span>
      `;
      mappingView.appendChild(newCard);
    } else {
      alert(`Onboarding error: ${data.error}`);
    }
  });
}


// Start App
window.onload = function() {
  lucide.createIcons();
  configureScenarioGuide(1);
  // Auto-seed Scenario 1 on launch
  fetch('/api/scenario/reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scenario: 1 })
  });
};
