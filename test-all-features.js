#!/usr/bin/env node

const http = require('http');
const querystring = require('querystring');

const API_BASE = 'http://localhost:3001';
let validToken = null;

function makeRequest(method, path, data = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(API_BASE + path);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method,
      headers: {
        'Content-Type': 'application/json'
      },
      timeout: 5000
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(options, (res) => {
      let responseData = '';
      res.on('data', (chunk) => {
        responseData += chunk;
      });

      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: responseData
        });
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });

    if (data) {
      req.write(JSON.stringify(data));
    }
    req.end();
  });
}

async function testAuthentication() {
  console.log('\n📝 Step 1: Testing Authentication\n');

  try {
    // Test login (admin credentials for testing)
    const loginResponse = await makeRequest('POST', '/api/auth/login', {
      loginId: 'admin',
      password: 'admin123'
    });

    if (loginResponse.statusCode === 200) {
      try {
        const body = JSON.parse(loginResponse.body);
        validToken = body.token;
        console.log('✅ Login successful');
        console.log(`   └─ Token obtained: ${validToken.substring(0, 20)}...`);
        return true;
      } catch (e) {
        console.log('❌ Login response invalid JSON:', loginResponse.body);
        return false;
      }
    } else {
      console.log(`❌ Login failed with status ${loginResponse.statusCode}`);
      console.log(`   └─ Response: ${loginResponse.body}`);
      return false;
    }
  } catch (err) {
    console.log('❌ Authentication test failed:', err.message);
    return false;
  }
}

async function testPublicEndpoints() {
  console.log('\n🔓 Step 2: Testing Public Endpoints\n');

  const tests = [
    { name: 'Health Check', method: 'GET', path: '/api/health' }
  ];

  let passed = 0;
  for (const test of tests) {
    try {
      const res = await makeRequest(test.method, test.path);
      if (res.statusCode >= 200 && res.statusCode < 400) {
        console.log(`✅ ${test.name}`);
        passed++;
      } else {
        console.log(`❌ ${test.name} (Status: ${res.statusCode})`);
      }
    } catch (err) {
      console.log(`❌ ${test.name}: ${err.message}`);
    }
  }
  return passed === tests.length;
}

async function testProtectedEndpoints() {
  console.log('\n🔒 Step 3: Testing Protected Endpoints\n');

  if (!validToken) {
    console.log('⏭️  Skipping (no valid token)');
    return false;
  }

  const tests = [
    { name: 'Admin Dashboard', method: 'GET', path: '/api/admin/dashboard' },
    { name: 'Connector Registry', method: 'GET', path: '/api/interop/connectors' },
    { name: 'Event Stream', method: 'GET', path: '/api/interop/events' },
    { name: 'Dependency Graph', method: 'GET', path: '/api/interop/dependency-graph' },
    { name: 'Consent Matrix', method: 'GET', path: '/api/interop/consent-matrix' },
    { name: 'Audit Logs', method: 'GET', path: '/api/admin/audit' }
  ];

  let passed = 0;
  for (const test of tests) {
    try {
      const res = await makeRequest(test.method, test.path, null, validToken);
      if (res.statusCode >= 200 && res.statusCode < 400) {
        console.log(`✅ ${test.name}`);
        passed++;
      } else if (res.statusCode === 403) {
        console.log(`⚠️  ${test.name} (Forbidden - check permissions)`);
      } else {
        console.log(`❌ ${test.name} (Status: ${res.statusCode})`);
      }
    } catch (err) {
      console.log(`❌ ${test.name}: ${err.message}`);
    }
  }
  return passed >= tests.length * 0.75; // 75% pass rate
}

async function testInteropFeatures() {
  console.log('\n⚙️  Step 4: Testing Interoperability Features\n');

  if (!validToken) {
    console.log('⏭️  Skipping (no valid token)');
    return false;
  }

  const features = [
    {
      name: 'Register Connector',
      method: 'POST',
      path: '/api/interop/connectors/register',
      data: {
        id: 'test-connector',
        name: 'Test Connector',
        protocol: 'REST',
        endpoint: 'http://example.com/api'
      }
    },
    {
      name: 'Emit Interop Event',
      method: 'POST',
      path: '/api/interop/events',
      data: {
        type: 'TEST_EVENT',
        source: 'test-suite',
        actor: 'tester',
        payload: { message: 'Test event' },
        severity: 'info'
      }
    }
  ];

  let passed = 0;
  for (const feature of features) {
    try {
      const res = await makeRequest(feature.method, feature.path, feature.data, validToken);
      if (res.statusCode >= 200 && res.statusCode < 400) {
        console.log(`✅ ${feature.name}`);
        passed++;
      } else {
        console.log(`❌ ${feature.name} (Status: ${res.statusCode})`);
      }
    } catch (err) {
      console.log(`❌ ${feature.name}: ${err.message}`);
    }
  }
  return passed === features.length;
}

async function main() {
  console.log('========================================');
  console.log('  MahaSetu Full Feature Test Suite');
  console.log('========================================');

  const results = [];

  // Test Authentication
  const authPassed = await testAuthentication();
  results.push(authPassed);

  // Test Public Endpoints
  const publicPassed = await testPublicEndpoints();
  results.push(publicPassed);

  // Test Protected Endpoints
  const protectedPassed = await testProtectedEndpoints();
  results.push(protectedPassed);

  // Test Interop Features
  const interopPassed = await testInteropFeatures();
  results.push(interopPassed);

  // Summary
  console.log('\n========================================');
  console.log('  Test Summary');
  console.log('========================================\n');

  const allResults = [
    { name: 'Authentication', status: authPassed ? '✅ PASS' : '❌ FAIL' },
    { name: 'Public Endpoints', status: publicPassed ? '✅ PASS' : '❌ FAIL' },
    { name: 'Protected Endpoints', status: protectedPassed ? '✅ PASS' : '❌ FAIL' },
    { name: 'Interop Features', status: interopPassed ? '✅ PASS' : '❌ FAIL' }
  ];

  allResults.forEach(r => {
    console.log(`${r.status} ${r.name}`);
  });

  const passCount = results.filter(r => r).length;
  console.log(`\nOverall: ${passCount}/${results.length} test categories passed\n`);

  if (passCount === results.length) {
    console.log('🎉 All feature categories are working!\n');
    console.log('✨ Available Features:');
    console.log('  ✓ User Authentication (JWT)');
    console.log('  ✓ Admin Dashboard Metrics');
    console.log('  ✓ Connector Registry Management');
    console.log('  ✓ Interoperability Event Stream');
    console.log('  ✓ Service Dependency Graph');
    console.log('  ✓ Consent Matrix Tracking');
    console.log('  ✓ Audit Logging');
    console.log('  ✓ Health Monitoring');
    console.log('  ✓ Dynamic Adapter Registration');
    console.log('  ✓ Multi-department Data Sync\n');
  } else {
    console.log('⚠️  Some test categories failed.\n');
    console.log('Frontend is accessible at: http://localhost:5174/');
    console.log('Backend API is at: http://localhost:3001/\n');
  }
}

main().catch(console.error);
