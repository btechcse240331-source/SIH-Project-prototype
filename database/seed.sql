-- Seed Departments for MahaSetu
-- Identity, PAN, Transport, Revenue, Municipal, Welfare

INSERT INTO departments (name, code, api_endpoint_mock) VALUES
('Identity', 'IDENTITY', 'http://localhost:3001/api/mock/identity'),
('PAN', 'PAN', 'http://localhost:3001/api/mock/pan'),
('Transport', 'TRANSPORT', 'http://localhost:3001/api/mock/transport'),
('Revenue', 'REVENUE', 'http://localhost:3001/api/mock/revenue'),
('Municipal', 'MUNICIPAL', 'http://localhost:3001/api/mock/municipal'),
('Welfare', 'WELFARE', 'http://localhost:3001/api/mock/welfare')
ON DUPLICATE KEY UPDATE
name=VALUES(name), api_endpoint_mock=VALUES(api_endpoint_mock);

