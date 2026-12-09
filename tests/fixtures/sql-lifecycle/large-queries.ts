export interface LargeQueryFixture {
  readonly tableCount: number;
  readonly sql: string;
  readonly characteristics: string;
}

const TABLE_COUNTS = {
  below50: 49,
  boundary50: 50,
  benchmark500: 500,
} as const;

function createJoinQuery(tableCount: number): string {
  if (!Number.isInteger(tableCount) || tableCount < 1) {
    throw new RangeError('tableCount must be a positive integer');
  }

  const joins = Array.from({ length: tableCount - 1 }, (_, index) => {
    const tableNumber = index + 2;
    return `\nJOIN table_${tableNumber} t${tableNumber} ON t${tableNumber}.id = t${tableNumber - 1}.parent_id`;
  });

  return `SELECT t1.id\nFROM table_1 t1${joins.join('')}\nWHERE t1.active = 1`;
}

export const largeQueryFixtures: Record<keyof typeof TABLE_COUNTS, LargeQueryFixture> = {
  below50: {
    tableCount: TABLE_COUNTS.below50,
    sql: createJoinQuery(TABLE_COUNTS.below50),
    characteristics: '49-table linear INNER JOIN chain with one WHERE predicate.',
  },
  boundary50: {
    tableCount: TABLE_COUNTS.boundary50,
    sql: createJoinQuery(TABLE_COUNTS.boundary50),
    characteristics: '50-table linear INNER JOIN chain with one WHERE predicate.',
  },
  benchmark500: {
    tableCount: TABLE_COUNTS.benchmark500,
    sql: createJoinQuery(TABLE_COUNTS.benchmark500),
    characteristics: '500-table linear INNER JOIN chain with one WHERE predicate.',
  },
};
