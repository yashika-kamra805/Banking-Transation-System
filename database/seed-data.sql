USE banking_db;

-- Sample customer profiles. Re-running this script does not duplicate emails.
INSERT INTO customers (full_name, email, phone, address)
VALUES
('Sample Customer 1', 'sample1@example.com', '9876500001', 'Delhi'),
('Sample Customer 2', 'sample2@example.com', '9876500002', 'Mumbai'),
('Sample Customer 3', 'sample3@example.com', '9876500003', 'Jaipur'),
('Sample Customer 4', 'sample4@example.com', '9876500004', 'Pune')
ON DUPLICATE KEY UPDATE
    full_name = VALUES(full_name),
    phone = VALUES(phone),
    address = VALUES(address);

-- General sample accounts for manual application testing.
INSERT INTO accounts
    (customer_id, account_number, account_type, balance, status)
SELECT customer_id, '9100000000000001', 'SAVINGS', 10000.00, 'ACTIVE'
FROM customers WHERE email = 'sample1@example.com'
ON DUPLICATE KEY UPDATE status = 'ACTIVE';

INSERT INTO accounts
    (customer_id, account_number, account_type, balance, status)
SELECT customer_id, '9100000000000002', 'SAVINGS', 15000.00, 'ACTIVE'
FROM customers WHERE email = 'sample2@example.com'
ON DUPLICATE KEY UPDATE status = 'ACTIVE';

INSERT INTO accounts
    (customer_id, account_number, account_type, balance, status)
SELECT customer_id, '9100000000000003', 'CURRENT', 20000.00, 'ACTIVE'
FROM customers WHERE email = 'sample3@example.com'
ON DUPLICATE KEY UPDATE status = 'ACTIVE';

INSERT INTO accounts
    (customer_id, account_number, account_type, balance, status)
SELECT customer_id, '9100000000000004', 'SAVINGS', 25000.00, 'ACTIVE'
FROM customers WHERE email = 'sample4@example.com'
ON DUPLICATE KEY UPDATE status = 'ACTIVE';

-- Dedicated performance accounts.
-- These account numbers MUST match PerformanceTestRunner.BENCHMARK_ACCOUNT_NUMBERS.
-- The runner performs real deposit operations against these accounts.
-- This script activates existing benchmark accounts but intentionally does not
-- reset their balances when the script is re-run.
INSERT INTO accounts
    (customer_id, account_number, account_type, balance, status)
SELECT customer_id, '4379813737220732', 'SAVINGS', 100000.00, 'ACTIVE'
FROM customers WHERE email = 'sample1@example.com'
ON DUPLICATE KEY UPDATE status = 'ACTIVE';

INSERT INTO accounts
    (customer_id, account_number, account_type, balance, status)
SELECT customer_id, '0723493934696148', 'SAVINGS', 100000.00, 'ACTIVE'
FROM customers WHERE email = 'sample2@example.com'
ON DUPLICATE KEY UPDATE status = 'ACTIVE';

INSERT INTO accounts
    (customer_id, account_number, account_type, balance, status)
SELECT customer_id, '1334454358546168', 'CURRENT', 100000.00, 'ACTIVE'
FROM customers WHERE email = 'sample3@example.com'
ON DUPLICATE KEY UPDATE status = 'ACTIVE';

INSERT INTO accounts
    (customer_id, account_number, account_type, balance, status)
SELECT customer_id, '1157481907002006', 'SAVINGS', 100000.00, 'ACTIVE'
FROM customers WHERE email = 'sample4@example.com'
ON DUPLICATE KEY UPDATE status = 'ACTIVE';
