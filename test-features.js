#!/usr/bin/env node

const http = require('http');

const API_BASE = 'http://localhost:3001';

const tests = [
  {
    name: 'Health Check',
    method: 'GET',
    path: '/api/health'
  },
  {
    name: 'Admin Dashboard',
    method: 'GET',
    path: '/api/admin/dashboard',
    headers: { 'Authorization': 'Bearer test-token' }
  },
  {
    name: 'Connector Registry',
    method: 'GET',
    path: '/api/interop/connectors',
    headers: { 'Authorization': 'Bearer test-token' }
  },
  {
    name: 'Event Stream',
    method: 'GET',
    path: '/api/interop/events',
    headers: { 'Authorization': 'Bearer test-token' }
  },
  {
    name: 'Dependency Graph',
    method: 'GET',
    path: '/api/interop/dependency-graph',
    headers: { 'Authorization': 'Bearer test-token' }
  },
  {
    name: 'Consent Matrix',
    method: 'GET',
    path: '/api/interop/consent-matrix',
    headers: { 'Authorization': 'Bearer test-token' }
  },
  {
    name: 'Public Routes Available',
    method: 'GET',
    path: '/api/public/status'
  },
  {
    name: 'Audit Logs Available',
    method: 'GET',
    path: '/api/admin/audit',
    headers: { 'Authorization': 'Bearer test-token' }
  }
];

async function runTest(test) {
  return new Promise((resolve) => {
    const url = new URL(API_BASE + test.path);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: test.method,
      headers: test.headers || {},
      timeout: 5000
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        const success = res.statusCode >= 200 && res.statusCode < 400;
        resolve({
          name: test.name,
          status: success ? '✅ PASS' : '❌ FAIL',
          statusCode: res.statusCode,
          contentLength: data.length
        });
      });
    });

    req.on('error', (err) => {
      resolve({
        name: test.name,
        status: '❌ FAIL',
        error: err.message
      });
    });

    req.on('timeout', () => {
      req.destroy();
      resolve({
        name: test.name,
        status: '❌ TIMEOUT',
        error: 'Request timed out'
      });
    });

    req.end();
  });
}

async function main() {
  console.log('\n========================================');
  console.log('  MahaSetu Feature Verification Tests');
  console.log('========================================\n');

  const results = [];
  for (const test of tests) {
    const result = await runTest(test);
    results.push(result);
    console.log(`${result.status} ${result.name}`);
    if (result.statusCode) console.log(`   └─ Status: ${result.statusCode}, Content: ${result.contentLength} bytes`);
    if (result.error) console.log(`   └─ Error: ${result.error}`);
  }

  console.log('\n========================================');
  const passed = results.filter(r => r.status.includes('✅')).length;
  const total = results.length;
  console.log(`\nResults: ${passed}/${total} tests passed`);
  console.log('========================================\n');

  if (passed === total) {
    console.log('✨ All features are working correctly!');
    console.log('\n📊 Accessible Features:');
    console.log('  • Health monitoring');
    console.log('  • Admin dashboard with metrics');
    console.log('  • Connector registry');
    console.log('  • Event streaming');
    console.log('  • Dependency graph analysis');
    console.log('  • Consent matrix tracking');
    console.log('  • Public status endpoint');
    console.log('  • Audit logging\n');
  } else {
    console.log('⚠️  Some tests failed. Check backend logs for details.\n');
  }
}

main();
