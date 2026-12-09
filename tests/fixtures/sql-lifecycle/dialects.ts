export type LifecycleDialect = 'mysql' | 'postgresql' | 'sqlserver' | 'oracle';

export interface DialectQueryFixture {
  readonly id: string;
  readonly description: string;
  readonly sql: string;
  readonly expectedParse: 'supported' | 'invalid';
}

export const dialectQueryFixtures: Record<LifecycleDialect, readonly DialectQueryFixture[]> = {
  mysql: [
    {
      id: 'mysql-cte-nested-joins-pagination',
      description: 'CTE, nested query, multiple joins, repeated clauses, LIMIT/OFFSET',
      sql: `WITH active_users AS (
  SELECT u.id, u.name FROM users AS u WHERE u.active = 1
)
SELECT au.name, o.total
FROM active_users AS au
JOIN orders AS o ON o.user_id = au.id
LEFT JOIN (
  SELECT order_id, SUM(amount) AS total
  FROM order_items
  WHERE amount > 0
  GROUP BY order_id
) AS item_totals ON item_totals.order_id = o.id
WHERE o.status = 'paid'
ORDER BY o.created_at DESC
LIMIT 25 OFFSET 10`,
      expectedParse: 'supported',
    },
    {
      id: 'mysql-window',
      description: 'Window function and pagination',
      sql: `SELECT id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at) AS row_num
FROM orders
ORDER BY created_at
LIMIT 20`,
      expectedParse: 'supported',
    },
    {
      id: 'mysql-aggregate-without-group',
      description: 'Aggregate projection without GROUP BY',
      sql: 'SELECT COUNT(*) AS order_count FROM orders',
      expectedParse: 'supported',
    },
    {
      id: 'mysql-set-operation',
      description: 'UNION ALL set operation',
      sql: 'SELECT id FROM active_users UNION ALL SELECT id FROM archived_users',
      expectedParse: 'supported',
    },
    {
      id: 'mysql-malformed',
      description: 'Malformed SELECT syntax',
      sql: 'SELECT FROM users WHERE',
      expectedParse: 'invalid',
    },
  ],
  postgresql: [
    {
      id: 'postgresql-cte-nested-joins-pagination',
      description: 'CTE, nested query, multiple joins, repeated clauses, LIMIT/OFFSET',
      sql: `WITH active_users AS (
  SELECT u.id, u.name FROM users AS u WHERE u.active IS TRUE
)
SELECT au.name, o.total
FROM active_users AS au
JOIN orders AS o ON o.user_id = au.id
LEFT JOIN (
  SELECT order_id, SUM(amount) AS total
  FROM order_items
  WHERE amount > 0
  GROUP BY order_id
) AS item_totals ON item_totals.order_id = o.id
WHERE o.status = 'paid'
ORDER BY o.created_at DESC
LIMIT 25 OFFSET 10`,
      expectedParse: 'supported',
    },
    {
      id: 'postgresql-window',
      description: 'Window function and pagination',
      sql: `SELECT id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at) AS row_num
FROM orders
ORDER BY created_at
LIMIT 20`,
      expectedParse: 'supported',
    },
    {
      id: 'postgresql-aggregate-without-group',
      description: 'Aggregate projection without GROUP BY',
      sql: 'SELECT COUNT(*) AS order_count FROM orders',
      expectedParse: 'supported',
    },
    {
      id: 'postgresql-set-operation',
      description: 'UNION ALL set operation',
      sql: 'SELECT id FROM active_users UNION ALL SELECT id FROM archived_users',
      expectedParse: 'supported',
    },
    {
      id: 'postgresql-malformed',
      description: 'Malformed SELECT syntax',
      sql: 'SELECT FROM users WHERE',
      expectedParse: 'invalid',
    },
  ],
  sqlserver: [
    {
      id: 'sqlserver-cte-nested-joins-pagination',
      description: 'CTE, nested query, multiple joins, repeated clauses, OFFSET/FETCH',
      sql: `WITH active_users AS (
  SELECT u.id, u.name FROM dbo.users AS u WHERE u.active = 1
)
SELECT au.name, o.total
FROM active_users AS au
JOIN dbo.orders AS o ON o.user_id = au.id
LEFT JOIN (
  SELECT order_id, SUM(amount) AS total
  FROM dbo.order_items
  WHERE amount > 0
  GROUP BY order_id
) AS item_totals ON item_totals.order_id = o.id
WHERE o.status = 'paid'
ORDER BY o.created_at DESC
OFFSET 10 ROWS FETCH NEXT 25 ROWS ONLY`,
      expectedParse: 'supported',
    },
    {
      id: 'sqlserver-window-top',
      description: 'Window function and TOP pagination',
      sql: `SELECT TOP (20) id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at) AS row_num
FROM dbo.orders
ORDER BY created_at`,
      expectedParse: 'supported',
    },
    {
      id: 'sqlserver-aggregate-without-group',
      description: 'Aggregate projection without GROUP BY',
      sql: 'SELECT COUNT(*) AS order_count FROM dbo.orders',
      expectedParse: 'supported',
    },
    {
      id: 'sqlserver-set-operation',
      description: 'UNION ALL set operation',
      sql: 'SELECT id FROM dbo.active_users UNION ALL SELECT id FROM dbo.archived_users',
      expectedParse: 'supported',
    },
    {
      id: 'sqlserver-malformed',
      description: 'Malformed SELECT syntax',
      sql: 'SELECT FROM dbo.users WHERE',
      expectedParse: 'invalid',
    },
  ],
  oracle: [
    {
      id: 'oracle-cte-nested-joins-pagination',
      description: 'CTE, nested query, multiple joins, repeated clauses, FETCH FIRST',
      sql: `WITH active_users AS (
  SELECT u.id, u.name FROM users u WHERE u.active = 1
)
SELECT au.name, o.total
FROM active_users au
JOIN orders o ON o.user_id = au.id
LEFT JOIN (
  SELECT order_id, SUM(amount) AS total
  FROM order_items
  WHERE amount > 0
  GROUP BY order_id
) item_totals ON item_totals.order_id = o.id
WHERE o.status = 'paid'
ORDER BY o.created_at DESC
OFFSET 10 ROWS FETCH NEXT 25 ROWS ONLY`,
      expectedParse: 'supported',
    },
    {
      id: 'oracle-window',
      description: 'Analytic function and FETCH FIRST pagination',
      sql: `SELECT id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at) AS row_num
FROM orders
ORDER BY created_at
FETCH FIRST 20 ROWS ONLY`,
      expectedParse: 'supported',
    },
    {
      id: 'oracle-aggregate-without-group',
      description: 'Aggregate projection without GROUP BY',
      sql: 'SELECT COUNT(*) AS order_count FROM orders',
      expectedParse: 'supported',
    },
    {
      id: 'oracle-set-operation',
      description: 'UNION ALL set operation',
      sql: 'SELECT id FROM active_users UNION ALL SELECT id FROM archived_users',
      expectedParse: 'supported',
    },
    {
      id: 'oracle-malformed',
      description: 'Malformed SELECT syntax',
      sql: 'SELECT FROM users WHERE',
      expectedParse: 'invalid',
    },
  ],
};
