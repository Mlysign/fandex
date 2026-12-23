import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { judgedSql, parseJudged } from "../../scripts/mood-sweep/judged";

// The judged moods and the SQL that stores them (scripts/mood-sweep/).

const dir = path.resolve(__dirname, "../../scripts/mood-sweep/judged");

describe("the judged files", () => {
  it.each(readdirSync(dir))("%s reads", (name) => {
    expect(parseJudged(name, readFileSync(path.join(dir, name), "utf8")).rows.length).toBeGreaterThan(0);
  });

  it("are refused with a mood nobody knows, a title twice, or a broken line", () => {
    expect(() => parseJudged("movie.tmdb.tsv", "603\ttwist,exited\n")).toThrow('no mood "exited"');
    expect(() => parseJudged("movie.tmdb.tsv", "603\ttwist\n603\tscare\n")).toThrow("twice");
    expect(() => parseJudged("movie.tmdb.tsv", "603 twist\n")).toThrow("movie.tmdb.tsv:1");
    expect(() => parseJudged("films.tsv", "")).toThrow("<type>.<source>.tsv");
  });
});

describe("the SQL", () => {
  it("fills what is unjudged, corrects its own, leaves a person's alone and skips what nobody holds", () => {
    const db = new DatabaseSync(":memory:");
    db.exec(`CREATE TABLE media_links (source TEXT, source_id TEXT, media_type TEXT, media_item_id TEXT, PRIMARY KEY (source, source_id, media_type));
      CREATE TABLE item_mood_pace (media_item_id TEXT PRIMARY KEY, moods TEXT, moods_source TEXT NOT NULL DEFAULT 'auto', pace TEXT, pace_source TEXT NOT NULL DEFAULT 'auto');
      CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT); INSERT INTO kv VALUES ('mood_pace_json', 'old'), ('other', 'x');
      INSERT INTO media_links VALUES ('tmdb','1','movie','new'), ('tmdb','2','movie','own'), ('tmdb','3','movie','theirs'), ('tmdb','4','movie','none'), ('tmdb','1','show','a show');
      INSERT INTO item_mood_pace (media_item_id, moods, moods_source, pace) VALUES ('own','calm','auto','bite'), ('theirs','calm','community',NULL);`);
    const sql = judgedSql([parseJudged("movie.tmdb.tsv", "1\texcite,scare\n2\tcheer\n3\tcheer\n4\t-\n99\tcheer\n")]).join("\n");
    const run = () => { const before = db.prepare("SELECT total_changes() n").get()!.n as number; db.exec(sql); return (db.prepare("SELECT total_changes() n").get()!.n as number) - before; };
    expect(run()).toBe(4); // Three titles and the kept answer.
    expect(db.prepare("SELECT media_item_id id, moods, pace FROM item_mood_pace ORDER BY 1").all().map((r) => ({ ...r }))).toEqual([
      { id: "new", moods: "scare,excite", pace: null }, { id: "none", moods: "", pace: null }, { id: "own", moods: "cheer", pace: "bite" }, { id: "theirs", moods: "calm", pace: null },
    ]);
    expect(db.prepare("SELECT key FROM kv").all()).toHaveLength(1);
    expect(run()).toBe(0);
  });
});
