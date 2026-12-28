// tests/helpers/mockSupabase.ts
// Lightweight stateful in-memory Supabase PostgREST + Storage mock for Unit & Integration tests.

export type TableData = Record<string, any[]>;

export interface MockSupabaseOptions {
  tables?: TableData;
  tableErrors?: Record<string, { message: string }>;
  storageError?: { message: string } | null;
}

const PK_BY_TABLE: Record<string, string> = {
  staff: "staff_id",
  customer: "cust_id",
  room_type: "room_type_id",
  room: "room_id",
  booking: "booking_id",
  payment: "payment_id",
  refund: "refund_id",
  service: "service_id",
  service_booking: "sb_id",
  tour: "tour_id",
  trip: "trip_id",
  trip_booking: "tb_id",
  maintenance_request: "maintenance_id",
  housekeeping_request: "hk_req_id",
  notification: "notif_id",
  pricing_rule: "pr_id",
};

function getNestedValue(row: any, field: string): any {
  if (!field.includes(".")) return row?.[field];
  return field.split(".").reduce((acc, part) => (acc == null ? undefined : acc[part]), row);
}

export function createMockSupabase(options: MockSupabaseOptions = {}) {
  const tables: TableData = {};
  for (const [k, v] of Object.entries(options.tables || {})) {
    tables[k] = v.map((r) => ({ ...r }));
  }

  const nextIdCounters: Record<string, number> = {};
  for (const [tableName, rows] of Object.entries(tables)) {
    const pk = PK_BY_TABLE[tableName];
    if (pk) {
      const maxId = rows.reduce((m, r) => Math.max(m, Number(r[pk] || 0)), 0);
      nextIdCounters[tableName] = maxId + 1;
    }
  }

  const uploadedObjects: Record<string, { data: any; contentType?: string }> = {};

  function ensureTable(name: string): any[] {
    if (!tables[name]) tables[name] = [];
    return tables[name];
  }

  function hydrateRow(tableName: string, row: any): any {
    const copy = { ...row };
    if (tableName === "booking" && !copy.customer && copy.customer_cust_id) {
      copy.customer = ensureTable("customer").find((c) => c.cust_id === copy.customer_cust_id) || null;
    }
    if (tableName === "room" && !copy.room_type && copy.room_type_room_type_id) {
      copy.room_type =
        ensureTable("room_type").find((rt) => rt.room_type_id === copy.room_type_room_type_id) || null;
    }
    if (tableName === "check_in_out") {
      if (!copy.booking && copy.booking_booking_id) {
        const b = ensureTable("booking").find((bk) => bk.booking_id === copy.booking_booking_id);
        if (b) copy.booking = hydrateRow("booking", b);
      }
      if (!copy.room && copy.room_room_id) {
        const r = ensureTable("room").find((rm) => rm.room_id === copy.room_room_id);
        if (r) copy.room = hydrateRow("room", r);
      }
    }
    if (tableName === "service_booking") {
      if (!copy.service && copy.service_service_id) {
        copy.service = ensureTable("service").find((s) => s.service_id === copy.service_service_id) || null;
      }
      if (!copy.booking && copy.booking_booking_id) {
        const b = ensureTable("booking").find((bk) => bk.booking_id === copy.booking_booking_id);
        if (b) copy.booking = hydrateRow("booking", b);
      }
      if (!copy.payment && copy.payment_id) {
        copy.payment = ensureTable("payment").find((p) => p.payment_id === copy.payment_id) || null;
      }
    }
    if (tableName === "trip" && !copy.tour && copy.tour_tour_id) {
      copy.tour = ensureTable("tour").find((t) => t.tour_id === copy.tour_tour_id) || null;
    }
    if (tableName === "trip_booking") {
      if (!copy.trip && copy.trip_trip_id) {
        const tr = ensureTable("trip").find((t) => t.trip_id === copy.trip_trip_id);
        if (tr) copy.trip = hydrateRow("trip", tr);
      }
      if (!copy.booking && copy.booking_booking_id) {
        const b = ensureTable("booking").find((bk) => bk.booking_id === copy.booking_booking_id);
        if (b) copy.booking = hydrateRow("booking", b);
      }
      if (!copy.payment && copy.payment_id) {
        copy.payment = ensureTable("payment").find((p) => p.payment_id === copy.payment_id) || null;
      }
    }
    if (tableName === "maintenance_request") {
      if (!copy.room && copy.room_room_id) {
        const r = ensureTable("room").find((rm) => rm.room_id === copy.room_room_id);
        if (r) copy.room = hydrateRow("room", r);
      }
      if (!copy.staff && copy.staff_staff_id) {
        copy.staff = ensureTable("staff").find((s) => s.staff_id === copy.staff_staff_id) || null;
      }
    }
    if (tableName === "housekeeping_request" && !copy.room && copy.room_room_id) {
      const r = ensureTable("room").find((rm) => rm.room_id === copy.room_room_id);
      if (r) copy.room = hydrateRow("room", r);
    }
    return copy;
  }

  function createBuilder(tableName: string) {
    let op: "select" | "insert" | "update" | "delete" = "select";
    let selectOpts: { count?: string; head?: boolean } | undefined;
    let payload: any = null;
    const filters: Array<(row: any) => boolean> = [];
    let orderSpec: { col: string; ascending: boolean } | null = null;
    let limitNum: number | null = null;
    let expectSingle = false;
    let expectMaybeSingle = false;

    const builder: any = {
      select(_cols?: string, opts?: { count?: string; head?: boolean }) {
        if (op === "select") {
          selectOpts = opts;
        }
        return builder;
      },
      insert(rows: any | any[]) {
        op = "insert";
        payload = Array.isArray(rows) ? rows : [rows];
        return builder;
      },
      upsert(rows: any | any[]) {
        op = "insert";
        payload = Array.isArray(rows) ? rows : [rows];
        return builder;
      },
      update(patch: Record<string, any>) {
        op = "update";
        payload = patch;
        return builder;
      },
      delete() {
        op = "delete";
        return builder;
      },
      eq(col: string, val: any) {
        filters.push((r) => getNestedValue(r, col) === val);
        return builder;
      },
      neq(col: string, val: any) {
        filters.push((r) => getNestedValue(r, col) !== val);
        return builder;
      },
      in(col: string, vals: any[]) {
        filters.push((r) => vals.includes(getNestedValue(r, col)));
        return builder;
      },
      ilike(col: string, pattern: string) {
        const needle = String(pattern).toLowerCase().replace(/^%|%$/g, "");
        filters.push((r) => String(getNestedValue(r, col) || "").toLowerCase() === needle);
        return builder;
      },
      gte(col: string, val: any) {
        filters.push((r) => {
          const v = getNestedValue(r, col);
          return v !== undefined && v !== null && String(v) >= String(val);
        });
        return builder;
      },
      lte(col: string, val: any) {
        filters.push((r) => {
          const v = getNestedValue(r, col);
          return v !== undefined && v !== null && String(v) <= String(val);
        });
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orderSpec = { col, ascending: opts?.ascending !== false };
        return builder;
      },
      limit(n: number) {
        limitNum = n;
        return builder;
      },
      single() {
        expectSingle = true;
        return builder;
      },
      maybeSingle() {
        expectMaybeSingle = true;
        return builder;
      },
      then(resolve: (val: any) => any, reject?: (err: any) => any) {
        return execute().then(resolve, reject);
      },
    };

    async function execute(): Promise<{ data: any; error: any; count?: number | null }> {
      if (options.tableErrors?.[tableName]) {
        return { data: null, error: options.tableErrors[tableName], count: null };
      }

      const rows = ensureTable(tableName);

      if (op === "insert") {
        const pk = PK_BY_TABLE[tableName];
        const inserted = (payload as any[]).map((item) => {
          const clone = { ...item };
          if (pk && (clone[pk] === undefined || clone[pk] === null)) {
            const nextId = nextIdCounters[tableName] || 1;
            nextIdCounters[tableName] = nextId + 1;
            clone[pk] = nextId;
          }
          rows.push(clone);
          return hydrateRow(tableName, clone);
        });

        if (expectSingle || expectMaybeSingle) {
          return { data: inserted[0] || null, error: null };
        }
        return { data: inserted, error: null };
      }

      if (op === "update") {
        const updated: any[] = [];
        for (let i = 0; i < rows.length; i++) {
          const hydrated = hydrateRow(tableName, rows[i]);
          if (filters.every((f) => f(hydrated))) {
            rows[i] = { ...rows[i], ...payload };
            updated.push(hydrateRow(tableName, rows[i]));
          }
        }
        if (expectSingle || expectMaybeSingle) {
          return { data: updated[0] || null, error: null };
        }
        return { data: updated, error: null };
      }

      if (op === "delete") {
        const deleted: any[] = [];
        const remaining: any[] = [];
        for (const r of rows) {
          const hydrated = hydrateRow(tableName, r);
          if (filters.every((f) => f(hydrated))) {
            deleted.push(hydrated);
          } else {
            remaining.push(r);
          }
        }
        tables[tableName] = remaining;
        return { data: deleted, error: null };
      }

      // op === "select"
      let matched = rows
        .map((r) => hydrateRow(tableName, r))
        .filter((r) => filters.every((f) => f(r)));

      if (orderSpec) {
        const { col, ascending } = orderSpec;
        matched.sort((a, b) => {
          const av = getNestedValue(a, col);
          const bv = getNestedValue(b, col);
          if (av === bv) return 0;
          if (av == null) return 1;
          if (bv == null) return -1;
          const cmp = av < bv ? -1 : 1;
          return ascending ? cmp : -cmp;
        });
      }

      const totalCount = matched.length;
      if (limitNum !== null) {
        matched = matched.slice(0, limitNum);
      }

      if (selectOpts?.head && selectOpts?.count === "exact") {
        return { data: null, error: null, count: totalCount };
      }

      if (expectSingle) {
        if (matched.length === 0) {
          return { data: null, error: { message: "Row not found", code: "PGRST116" } };
        }
        return { data: matched[0], error: null };
      }

      if (expectMaybeSingle) {
        return { data: matched[0] || null, error: null };
      }

      return {
        data: matched,
        error: null,
        count: selectOpts?.count === "exact" ? totalCount : undefined,
      };
    }

    return builder;
  }

  return {
    tables,
    uploadedObjects,
    from(tableName: string) {
      return createBuilder(tableName);
    },
    storage: {
      from(bucket: string) {
        return {
          async upload(path: string, data: any, opts?: { contentType?: string }) {
            if (options.storageError) {
              return { data: null, error: options.storageError };
            }
            uploadedObjects[`${bucket}/${path}`] = { data, contentType: opts?.contentType };
            return { data: { path }, error: null };
          },
          getPublicUrl(path: string) {
            return {
              data: {
                publicUrl: `https://mock.supabase.co/storage/v1/object/public/${bucket}/${path}`,
              },
            };
          },
          async remove(paths: string[]) {
            for (const p of paths) {
              delete uploadedObjects[`${bucket}/${p}`];
            }
            return { data: paths, error: null };
          },
        };
      },
    },
  };
}
