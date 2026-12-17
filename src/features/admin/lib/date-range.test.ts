import { describe, expect, it } from "vitest";
import {
  elapsedRangeDays,
  fillDaySeries,
  addDaysKey,
  activePreset,
  presetIsAmbiguous,
  dateKeyOf,
  endOfDayLocal,
  monthGrid,
  startOfDayLocal,
  timeOf,
  DATE_PRESETS,
  REPORT_DATE_PRESETS,
  bucketLabel,
  rangeSummary,
  seriesBucket,
  ubIso,
  ubIsoEnd,
  dayStartIso,
  dayEndIso,
  isoToDay,
  isoEndToDay,
} from "./date-range";

describe("addDaysKey", () => {
  it("crosses a month boundary", () => {
    expect(addDaysKey("2026-08-29", 5)).toBe("2026-09-03");
  });
  it("crosses a year boundary backwards", () => {
    expect(addDaysKey("2026-01-02", -5)).toBe("2025-12-28");
  });
  it("handles a leap day", () => {
    expect(addDaysKey("2028-02-28", 1)).toBe("2028-02-29");
  });
});

describe("day bounds", () => {
  it("ends the day at 23:59, not the next midnight", () => {
    // The query uses `lte`; T00:00 of the next day would swallow its first
    // orders into the previous day's range.
    expect(endOfDayLocal("2026-08-29")).toBe("2026-08-29T23:59");
    expect(startOfDayLocal("2026-08-29")).toBe("2026-08-29T00:00");
  });
});

describe("presets", () => {
  const today = "2026-08-29";

  it("«Өнөөдөр» covers exactly one day", () => {
    const r = DATE_PRESETS.find((p) => p.id === "today")!.range(today)!;
    expect(r).toEqual({ from: "2026-08-29T00:00", to: "2026-08-29T23:59" });
  });

  it("«7 хоног» includes today, so it spans 7 days not 8", () => {
    const r = DATE_PRESETS.find((p) => p.id === "7d")!.range(today)!;
    expect(r.from).toBe("2026-08-23T00:00");
    expect(r.to).toBe("2026-08-29T23:59");
  });

  it("«Бүх хугацаа» clears the range", () => {
    expect(DATE_PRESETS.find((p) => p.id === "all")!.range(today)).toBeNull();
  });
});

describe("activePreset", () => {
  const today = "2026-08-29";
  it("recognises a preset round-tripped through the URL", () => {
    expect(activePreset("2026-08-29T00:00", "2026-08-29T23:59", today)).toBe(
      "today",
    );
  });
  it("calls an empty range «all»", () => {
    expect(activePreset(undefined, undefined, today)).toBe("all");
  });
  it("honours the clicked preset when two presets share a range", () => {
    // 11-07: «Энэ сар» (11-01–11-07) нь «7 хоног»-той яг ижил муж.
    const t = "2026-11-07";
    const from = "2026-11-01T00:00";
    const to = "2026-11-07T23:59";
    expect(activePreset(from, to, t, REPORT_DATE_PRESETS)).toBe("7d");
    expect(activePreset(from, to, t, REPORT_DATE_PRESETS, "month")).toBe(
      "month",
    );
    // A stale hint that no longer matches the range is ignored.
    expect(
      activePreset(
        "2026-11-07T00:00",
        "2026-11-07T23:59",
        t,
        REPORT_DATE_PRESETS,
        "month",
      ),
    ).toBe("today");
  });
  it("flags only overlapping presets as ambiguous", () => {
    expect(presetIsAmbiguous("month", "2026-11-07", REPORT_DATE_PRESETS)).toBe(
      true,
    );
    expect(presetIsAmbiguous("month", "2026-11-20", REPORT_DATE_PRESETS)).toBe(
      false,
    );
    expect(presetIsAmbiguous("today", "2026-11-01", REPORT_DATE_PRESETS)).toBe(
      true,
    );
  });
  it("calls anything else «custom»", () => {
    expect(activePreset("2026-08-01T09:00", "2026-08-04T18:00", today)).toBe(
      "custom",
    );
  });
});

describe("parsing back out of the URL", () => {
  it("splits a datetime-local value", () => {
    expect(dateKeyOf("2026-08-29T14:30")).toBe("2026-08-29");
    expect(timeOf("2026-08-29T14:30", "00:00")).toBe("14:30");
  });
  it("falls back rather than throwing on junk", () => {
    expect(dateKeyOf("nonsense")).toBe("");
    expect(timeOf(undefined, "23:59")).toBe("23:59");
  });
});

describe("monthGrid", () => {
  it("is Monday-first and pads to whole weeks", () => {
    // 2026-08-01 is a Saturday → five leading blanks under Да–Ба.
    const cells = monthGrid(2026, 7);
    expect(cells.length % 7).toBe(0);
    expect(cells.slice(0, 5).every((c) => c === null)).toBe(true);
    expect(cells[5]).toBe("2026-08-01");
  });

  it("covers every day of the month exactly once", () => {
    const days = monthGrid(2026, 1).filter(Boolean); // February 2026
    expect(days).toHaveLength(28);
    expect(new Set(days).size).toBe(28);
  });
});

describe("тайлангийн presets", () => {
  const preset = (id: string, today: string) =>
    REPORT_DATE_PRESETS.find((p) => p.id === id)!.range(today)!;

  it("«Энэ сар» нь сарын 1-нээс өнөөдрийг хүртэл", () => {
    expect(preset("month", "2026-09-13")).toEqual({
      from: "2026-09-01T00:00",
      to: "2026-09-13T23:59",
    });
  });

  it("«Өнгөрсөн сар» нь бүтэн сар — 31 хоногтой сарыг богиносгохгүй", () => {
    expect(preset("prev-month", "2026-09-13")).toEqual({
      from: "2026-08-01T00:00",
      to: "2026-08-31T23:59",
    });
  });

  it("«Өнгөрсөн сар» нь 1-р сард өмнөх ЖИЛ рүү унана", () => {
    expect(preset("prev-month", "2026-01-05")).toEqual({
      from: "2025-12-01T00:00",
      to: "2025-12-31T23:59",
    });
  });

  it("«Өнгөрсөн сар» нь өндөр жилийн 2-р сарыг 29 хоногоор дуусгана", () => {
    expect(preset("prev-month", "2028-03-10").to).toBe("2028-02-29T23:59");
  });

  it("«Энэ жил» нь 1-р сарын 1-нээс", () => {
    expect(preset("year", "2026-09-13").from).toBe("2026-01-01T00:00");
  });

  it("activePreset нь тайлангийн багцыг таних ёстой", () => {
    const r = preset("month", "2026-09-13");
    expect(activePreset(r.from, r.to, "2026-09-13", REPORT_DATE_PRESETS)).toBe(
      "month",
    );
    // Захиалгын багцад «энэ сар» гэж байхгүй тул тэнд «custom».
    expect(activePreset(r.from, r.to, "2026-09-13")).toBe("custom");
  });
});

describe("seriesBucket", () => {
  it("мужгүй бол сараар", () => {
    expect(seriesBucket(undefined, undefined)).toBe("month");
  });
  it("нэг сарын муж өдрөөр", () => {
    expect(seriesBucket("2026-09-01T00:00", "2026-09-30T23:59")).toBe("day");
  });
  it("яг 62 хоног хүртэл өдрөөр, түүнээс цааш сараар", () => {
    // 2026-08-01 … 2026-10-01 = 62 хоног (эхний өдөр оролцоно).
    expect(seriesBucket("2026-08-01T00:00", "2026-10-01T23:59")).toBe("day");
    expect(seriesBucket("2026-08-01T00:00", "2026-10-02T23:59")).toBe("month");
  });
});

describe("bucketLabel", () => {
  it("сарыг монголоор, өдрийг товчоор", () => {
    expect(bucketLabel("2026-09")).toBe("9-р сар");
    expect(bucketLabel("2026-09-03")).toBe("9/3");
  });
});

describe("ubIso", () => {
  it("+08:00-г наана — серверийн бүс шийдэхгүй", () => {
    expect(ubIso("2026-09-13T00:00")).toBe("2026-09-13T00:00:00+08:00");
  });
  it("хоосон утга нь undefined хэвээр", () => {
    expect(ubIso(undefined)).toBeUndefined();
  });
});

describe("rangeSummary", () => {
  it("мужгүй бол «Бүх хугацаа»", () => {
    expect(rangeSummary(undefined, undefined)).toBe("Бүх хугацаа");
  });
  it("нэг өдрийг давхарлахгүй", () => {
    expect(rangeSummary("2026-09-13T00:00", "2026-09-13T23:59")).toBe(
      "2026-09-13",
    );
  });
});

/**
 * Тайлангийн мужийн хил (docs/planning/report-audit.md F13). SQL (0111) нь
 * `created_at >= ubIso(from) and created_at < ubIsoEnd(to)` гэж шүүнэ.
 */
describe("тайлангийн мужийн хил", () => {
  const inRange = (instant: string, from: string, to: string) => {
    const t = Date.parse(instant);
    return t >= Date.parse(ubIso(from)!) && t < Date.parse(ubIsoEnd(to)!);
  };
  const preset = (id: string, today: string) =>
    REPORT_DATE_PRESETS.find((p) => p.id === id)!.range(today)!;

  it("УБ-ийн 00:00 нь UTC-ийн өмнөх өдрийн 16:00", () => {
    expect(new Date(ubIso("2026-09-01T00:00")!).toISOString()).toBe(
      "2026-08-31T16:00:00.000Z",
    );
  });

  it("ubIsoEnd нь `to`-гийн дараагийн минут", () => {
    expect(ubIsoEnd("2026-08-31T23:59")).toBe("2026-08-31T16:00:00.000Z");
    expect(ubIsoEnd(undefined)).toBeUndefined();
    expect(ubIsoEnd("garbage")).toBeUndefined();
  });

  it("23:30 УБ-ийн захиалга тэр өдрийнхөө мужид багтана", () => {
    expect(
      inRange(
        "2026-08-31T23:30:00+08:00",
        "2026-08-01T00:00",
        "2026-08-31T23:59",
      ),
    ).toBe(true);
    expect(
      inRange(
        "2026-08-31T23:30:00+08:00",
        "2026-09-01T00:00",
        "2026-09-30T23:59",
      ),
    ).toBe(false);
  });

  it("23:59:30 УБ-ийн захиалга тэр өдрийн «Өнөөдөр» мужид багтана", () => {
    const r = preset("today", "2026-08-31");
    expect(inRange("2026-08-31T23:59:30+08:00", r.from, r.to)).toBe(true);
  });

  it("«Өнгөрсөн сар» ба «Энэ сар» давхцахгүй, цоорхойгүй", () => {
    const prev = preset("prev-month", "2026-09-13");
    const cur = preset("month", "2026-09-13");
    for (const edge of [
      "2026-08-31T23:59:59.500+08:00",
      "2026-09-01T00:00:00.000+08:00",
    ]) {
      const hits =
        Number(inRange(edge, prev.from, prev.to)) +
        Number(inRange(edge, cur.from, cur.to));
      expect(hits).toBe(1);
    }
  });
});

describe("өдрөөр сонгох хугацаа", () => {
  it("эхлэх өдөр 00:00 УБ, дуусах өдөр бүтнээрээ", () => {
    expect(dayStartIso("2026-11-01")).toBe("2026-11-01T00:00:00+08:00");
    expect(dayEndIso("2026-11-03")).toBe("2026-11-03T16:00:00.000Z");
  });

  it("урвуу хөрвүүлэлт өдрөө буцаана", () => {
    expect(isoToDay(dayStartIso("2026-11-01"))).toBe("2026-11-01");
    expect(isoEndToDay(dayEndIso("2026-11-03"))).toBe("2026-11-03");
  });

  it("хоосон утга", () => {
    expect(dayStartIso("")).toBeNull();
    expect(dayEndIso("")).toBeNull();
    expect(isoToDay(null)).toBe("");
    expect(isoEndToDay("бишээ")).toBe("");
  });
});

describe("elapsedRangeDays", () => {
  it("хоёр захаа оруулна, ирээдүйг өнөөдрөөр таслана", () => {
    expect(
      elapsedRangeDays("2026-12-01T00:00", "2026-12-31T23:59", "2026-12-17"),
    ).toBe(17);
    expect(
      elapsedRangeDays("2026-11-01T00:00", "2026-11-30T23:59", "2026-12-17"),
    ).toBe(30);
  });
  it("эхлэлгүй муж → null", () => {
    expect(elapsedRangeDays(undefined, undefined, "2026-12-17")).toBeNull();
  });
});

describe("fillDaySeries", () => {
  it("хоосон өдрийг 0-ээр нөхнө", () => {
    const rows = [
      { bucket: "2026-12-02", v: 5 },
      { bucket: "2026-12-04", v: 7 },
    ];
    const out = fillDaySeries(
      rows,
      "2026-12-01T00:00",
      "2026-12-31T23:59",
      "2026-12-05",
      (bucket) => ({ bucket, v: 0 }),
    );
    expect(out.map((r) => r.v)).toEqual([0, 5, 0, 7, 0]);
  });
});
