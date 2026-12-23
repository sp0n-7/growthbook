import BigQuery from "../src/integrations/BigQuery";
import type SqlIntegration from "../src/integrations/SqlIntegration";
import { getSourceIntegrationObject } from "../src/services/datasource";
import { DataSourceInterface, DataSourceType } from "../types/datasource";
import { MetricInterface } from "../types/metric";

describe("bigquery integration", () => {
  const bqIntegration = new BigQuery("", {});

  it("builds the correct aggregate metric column", () => {
    const baseMetric: MetricInterface = {
      datasource: "",
      dateCreated: new Date(),
      dateUpdated: new Date(),
      description: "",
      id: "",
      ignoreNulls: false,
      inverse: false,
      name: "",
      organization: "",
      owner: "",
      queries: [],
      runStarted: null,
      type: "binomial",
      userIdColumns: {
        user_id: "user_id",
        anonymous_id: "anonymous_id",
      },
      windowSettings: {
        type: "conversion",
        windowUnit: "hours",
        windowValue: 72,
        delayHours: 0,
      },
      cappingSettings: {
        type: "",
        value: 0,
      },
      userIdTypes: ["anonymous_id", "user_id"],
    };

    const customNumberAggMetric: MetricInterface = {
      ...baseMetric,
      ...{
        type: "count",
        queryFormat: "sql",
        aggregation: "33",
      },
    };
    const customCountAgg: MetricInterface = {
      ...baseMetric,
      ...{
        type: "count",
        queryFormat: "sql",
        aggregation: "COUNT(*) / (5 + COUNT(*))",
      },
    };
    const normalSqlMetric: MetricInterface = {
      ...baseMetric,
      ...{
        type: "count",
        queryFormat: "sql",
      },
    };
    // builder metrics not tested

    expect(
      bqIntegration["addCaseWhenTimeFilter"](
        "val",
        normalSqlMetric,
        false,
        new Date(),
        false
      ).replace(/\s+/g, " ")
    ).toEqual(
      "(CASE WHEN m.timestamp >= d.timestamp AND m.timestamp <= DATETIME_ADD(d.timestamp, INTERVAL 72 HOUR) THEN val ELSE NULL END)"
    );

    const date = new Date();
    const endDateFilter = `AND m.timestamp <= ${bqIntegration["toTimestamp"](
      date
    )}`;
    expect(
      bqIntegration["addCaseWhenTimeFilter"](
        "val",
        normalSqlMetric,
        true,
        date,
        false
      ).replace(/\s+/g, " ")
    ).toEqual(
      `(CASE WHEN m.timestamp >= d.timestamp ${endDateFilter} THEN val ELSE NULL END)`
    );

    expect(
      bqIntegration["addCaseWhenTimeFilter"](
        "val",
        normalSqlMetric,
        true,
        new Date(),
        true
      ).replace(/\s+/g, " ")
    ).toEqual(
      `(CASE WHEN m.timestamp >= d.timestamp ${endDateFilter} AND date_trunc(m.timestamp, DAY) <= dr.day THEN val ELSE NULL END)`
    );

    expect(
      bqIntegration["getAggregateMetricColumn"](customNumberAggMetric)
    ).toEqual("(CASE WHEN value IS NOT NULL THEN 33 ELSE 0 END)");
    expect(bqIntegration["getAggregateMetricColumn"](customCountAgg)).toEqual(
      "COUNT(value) / (5 + COUNT(value))"
    );
    expect(bqIntegration["getAggregateMetricColumn"](normalSqlMetric)).toEqual(
      "SUM(COALESCE(value, 0))"
    );
  });
  it("correctly picks date windows", () => {
    const bqIntegration = new BigQuery("", {});
    const baseMetric: MetricInterface = {
      datasource: "",
      dateCreated: new Date(),
      dateUpdated: new Date(),
      description: "",
      id: "",
      ignoreNulls: false,
      inverse: false,
      name: "",
      organization: "",
      owner: "",
      queries: [],
      runStarted: null,
      type: "binomial",
      userIdColumns: {
        user_id: "user_id",
        anonymous_id: "anonymous_id",
      },
      windowSettings: {
        type: "conversion",
        windowUnit: "hours",
        windowValue: 72,
        delayHours: 0,
      },
      cappingSettings: {
        type: "",
        value: 0,
      },
      userIdTypes: ["anonymous_id", "user_id"],
    };

    const numeratorMetric: MetricInterface = {
      ...baseMetric,
      windowSettings: {
        type: "conversion",
        windowUnit: "hours",
        windowValue: 24,
        delayHours: -4,
      },
    };
    const denominatorCountMetric: MetricInterface = {
      ...baseMetric,
      type: "count",

      windowSettings: {
        type: "conversion",
        windowUnit: "hours",
        windowValue: 1,
        delayHours: 0,
      },
    };
    const denominatorBinomialMetric: MetricInterface = {
      ...baseMetric,
      windowSettings: {
        type: "conversion",
        windowUnit: "hours",
        windowValue: 1,
        delayHours: 0,
      },
    };
    const activationMetric: MetricInterface = {
      ...baseMetric,
      windowSettings: {
        type: "conversion",
        windowUnit: "hours",
        windowValue: 72,
        delayHours: 0,
      },
    };

    // standard metric
    expect(
      bqIntegration["getMaxHoursToConvert"](false, [numeratorMetric], null)
    ).toEqual(20);

    // funnel metric
    expect(
      bqIntegration["getMaxHoursToConvert"](
        true,
        [denominatorBinomialMetric].concat([numeratorMetric]),
        null
      )
    ).toEqual(21);

    // ratio metric
    expect(
      bqIntegration["getMaxHoursToConvert"](
        false,
        [denominatorCountMetric].concat([numeratorMetric]),
        null
      )
    ).toEqual(20);

    // ratio metric activated
    expect(
      bqIntegration["getMaxHoursToConvert"](
        false,
        [denominatorCountMetric].concat([numeratorMetric]),
        activationMetric
      )
    ).toEqual(92);
  });
  it("escape single quotes and backslash correctly", () => {
    expect(bqIntegration["escapeStringLiteral"](`test\\'string`)).toEqual(
      `test\\\\\\'string`
    );
  });
});

describe("getTableData", () => {
  // Per warehouse: the table it reads the columns of "db"."sch" from.
  const warehouses: [DataSourceType, string][] = [
    ["bigquery", "`db.sch.INFORMATION_SCHEMA.COLUMNS`"],
    ["snowflake", "db.information_schema.columns"],
    ["databricks", "db.information_schema.columns"],
    ["athena", "db.information_schema.columns"],
    ["presto", "db.information_schema.columns"],
    ["mssql", "db.information_schema.columns"],
    ["vertica", "db.v_catalog.columns"],
    ["redshift", "SVV_COLUMNS"],
    ["postgres", "information_schema.columns"],
    ["mysql", "information_schema.columns"],
    ["clickhouse", "information_schema.columns"],
  ];
  const unquotedPathWarehouses = warehouses.filter(([, from]) =>
    from.startsWith("db.")
  );

  function setup(type: DataSourceType) {
    const integration = getSourceIntegrationObject(
      // @ts-expect-error -- context not needed for test
      "",
      { type } as DataSourceInterface
    ) as SqlIntegration;
    const runQuery = jest
      .spyOn(integration, "runQuery")
      .mockResolvedValue({ rows: [] });
    return { integration, runQuery };
  }

  async function lookupSql(
    type: DataSourceType,
    database: string,
    schema: string,
    table: string
  ) {
    const { integration, runQuery } = setup(type);
    await integration.getTableData(database, schema, table);
    return runQuery.mock.calls[0][0].replace(/\s+/g, " ");
  }

  it.each(warehouses)(
    "%s puts ordinary names into the query as given",
    async (type, from) => {
      expect(await lookupSql(type, "db", "sch", "tbl")).toContain(
        `FROM ${from} WHERE table_name = 'tbl' AND table_schema = 'sch' AND table_catalog = 'db'`
      );
    }
  );

  async function expectRejectedInAnyName(type: DataSourceType, bad: string) {
    const { integration, runQuery } = setup(type);
    await expect(integration.getTableData(bad, "sch", "tbl")).rejects.toThrow();
    await expect(integration.getTableData("db", bad, "tbl")).rejects.toThrow();
    await expect(integration.getTableData("db", "sch", bad)).rejects.toThrow();
    expect(runQuery).not.toHaveBeenCalled();
  }

  // These read a backslash inside a string as a backslash.
  const literalBackslashWarehouses: DataSourceType[] = ["mssql", "presto"];

  it.each(warehouses)("%s rejects a single quote in any name", async (type) => {
    await expectRejectedInAnyName(type, "a'b");
  });

  it.each(
    warehouses.filter(([type]) => !literalBackslashWarehouses.includes(type))
  )("%s rejects a backslash in any name", async (type) => {
    await expectRejectedInAnyName(type, "a\\b");
    await expectRejectedInAnyName(type, "a\\");
  });

  it.each(literalBackslashWarehouses)(
    "%s puts a backslash in a schema into the query as given",
    async (type) => {
      expect(await lookupSql(type, "db", "CORP\\alice", "tbl")).toContain(
        "table_name = 'tbl' AND table_schema = 'CORP\\alice' AND table_catalog = 'db'"
      );
    }
  );

  it.each(unquotedPathWarehouses)(
    "%s rejects a database that is not one name in its table path",
    async (type) => {
      const { integration, runQuery } = setup(type);
      for (const bad of [
        "db x",
        "db.other",
        "db--",
        "db;",
        "db/*",
        'db"',
        "(db)",
        "$db",
      ]) {
        await expect(
          integration.getTableData(bad, "sch", "tbl")
        ).rejects.toThrow();
      }
      expect(runQuery).not.toHaveBeenCalled();
    }
  );

  it("rejects a BigQuery project or dataset that ends the quoted table path", async () => {
    const { integration, runQuery } = setup("bigquery");
    await expect(
      integration.getTableData("d`b", "sch", "tbl")
    ).rejects.toThrow();
    await expect(
      integration.getTableData("db", "s`ch", "tbl")
    ).rejects.toThrow();
    expect(runQuery).not.toHaveBeenCalled();
  });

  it("rejects a backslash in the BigQuery datasets it lists columns for", () => {
    const { integration } = setup("bigquery");
    expect(() => integration.getInformationSchemaTable("sch\\")).toThrow();
  });

  it("accepts a BigQuery project that only works in the quoted table path", async () => {
    expect(
      await lookupSql("bigquery", "example.com:my-proj", "my_dataset", "tbl")
    ).toContain(
      "FROM `example.com:my-proj.my_dataset.INFORMATION_SCHEMA.COLUMNS`"
    );
  });

  it.each([
    ["snowflake", "ANALYTICS$PROD"],
    ["mssql", "Sales$EU"],
    ["mssql", "Sales#2025"],
    ["mssql", "Sales@EU"],
    ["mssql", "Ventas_España"],
  ] as const)("%s accepts %s as a database", async (type, database) => {
    expect(await lookupSql(type, database, "sch", "tbl")).toContain(
      `FROM ${database}.information_schema.columns`
    );
  });

  it("vertica accepts a dollar sign in a database", async () => {
    expect(await lookupSql("vertica", "sales$eu", "sch", "tbl")).toContain(
      "FROM sales$eu.v_catalog.columns"
    );
  });

  it.each([
    ["snowflake", "db#1"],
    ["databricks", "db$1"],
    ["athena", "db$1"],
    ["presto", "db$1"],
    ["vertica", "db#1"],
  ] as const)("%s rejects %s as a database", async (type, database) => {
    const { integration, runQuery } = setup(type);
    await expect(
      integration.getTableData(database, "sch", "tbl")
    ).rejects.toThrow();
    expect(runQuery).not.toHaveBeenCalled();
  });

  it.each(["postgres", "redshift"] as const)(
    "%s accepts any database and schema, which its table path leaves out",
    async (type) => {
      expect(await lookupSql(type, "my-db", "My Schema", "tbl")).toContain(
        "table_schema = 'My Schema' AND table_catalog = 'my-db'"
      );
    }
  );
});
