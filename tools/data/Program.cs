// catalogue <out.json>        species, forms and shiny availability, taken from the core
// check <samples> <expected>  scans the reference saves and compares. Add --write to record new answers
using System.Text.Encodings.Web;
using System.Text.Json;
using PKHeX.Core;
using Shinydex;

var opts = new JsonSerializerOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
if (args[0] == "check")
{
    var now = new SortedDictionary<string, string[]>(StringComparer.Ordinal);
    foreach (var f in Directory.GetFiles(args[1], "*.sav").Order(StringComparer.Ordinal))
    {
        var s = Reader.Scan(File.ReadAllBytes(f)) ?? throw new Exception($"{f}: not recognised");
        foreach (var x in s.Shinies)
        {
            var again = Reader.Parse(Convert.FromBase64String(x.Raw), x.Context);
            if (again is null || !x.Key.StartsWith(again.Key) || again.Species != x.Species)
                throw new Exception($"{f}: stored bytes of {x.Name} did not read back the same");
        }
        now[Path.GetFileName(f)] = [$"{s.Game} | {s.Trainer} {s.TrainerId} | {s.Play}", .. s.Shinies.Select(x => $"{x.Key} {x.Name} L{x.Level} {x.Met ?? "undated"} @ {x.Place}")];
    }
    var text = JsonSerializer.Serialize(now, new JsonSerializerOptions(opts) { WriteIndented = true });
    if (args.Contains("--write")) { File.WriteAllText(args[2], text); Console.WriteLine("Recorded."); return 0; }
    if (File.ReadAllText(args[2]).Trim() == text.Trim()) { Console.WriteLine($"{now.Count} saves, {now.Values.Sum(v => v.Length - 1)} shinies: all match."); return 0; }
    // Wording of place names may change between cores. Everything before the @ must not.
    static string Strict(string t) => System.Text.RegularExpressions.Regex.Replace(t, @" @ [^\n]*", "").Trim();
    if (Strict(File.ReadAllText(args[2])) == Strict(text)) { Console.WriteLine($"{now.Count} saves, {now.Values.Sum(v => v.Length - 1)} shinies: all match, but some place names are worded differently."); return 0; }
    File.WriteAllText(args[2] + ".actual", text);
    Console.Error.WriteLine($"Results differ from {args[2]}. See {args[2]}.actual"); return 1;
}

var text2 = GameInfo.GetStrings("en");
var groups = new List<(string Type, List<GameVersion> V, SaveFile Sav)>();
foreach (var v in Enum.GetValues<GameVersion>().Distinct())
{
    if (v == 0 || (int)v >= text2.gamelist.Length || string.IsNullOrWhiteSpace(text2.gamelist[(int)v])) continue;
    SaveFile sav;
    try { sav = BlankSaveFile.Get(v, "PKHeX"); } catch { continue; } // no save support in this core
    if (groups.Find(g => g.Type == sav.GetType().Name) is { V: not null } g0) g0.V.Add(v); else groups.Add((sav.GetType().Name, [v], sav));
}
groups = [.. groups.OrderBy(g => g.Sav.Generation)];
int max = groups.Max(g => g.Sav.MaxSpeciesID);
var status = groups.Select(_ => new int[max + 1]).ToArray(); // 0 absent, 1 shiny locked, 2 gift or event, 3 possible
Parallel.For(0, groups.Count, gi =>
{
    var (_, versions, sav) = groups[gi]; var a = status[gi];
    foreach (var g in versions)
        for (ushort sp = 1; sp <= sav.MaxSpeciesID; sp++)
        {
            if (a[sp] == 3 || !sav.Personal.IsSpeciesInGame(sp)) continue;
            for (byte f = 0; f < Math.Max((byte)1, sav.Personal[sp].FormCount) && a[sp] < 3; f++)
            {
                if (!sav.Personal.IsPresentInGame(sp, f)) continue;
                var pk = sav.BlankPKM; pk.Species = sp; pk.Form = f; pk.CurrentLevel = 100;
                foreach (var e in EncounterMovesetGenerator.GenerateEncounters(pk, ReadOnlyMemory<ushort>.Empty, g))
                {
                    var r = e is IShinyPotential { Shiny: Shiny.Never } ? 1 : e is MysteryGift || e.GetType().Name.Contains("Gift") ? 2 : 3;
                    a[sp] = Math.Max(a[sp], r);
                    if (r == 3) break;
                }
            }
        }
});
var forms = new Dictionary<int, string[]>();
for (ushort sp = 1; sp <= max; sp++)
{
    var names = new SortedDictionary<int, string>();
    foreach (var g in groups.Where(g => g.Sav.Generation >= 6))
        for (byte f = 1; sp <= g.Sav.MaxSpeciesID && f < g.Sav.Personal[sp].FormCount; f++)
            if (ShowdownParsing.GetStringFromForm(f, text2, sp, g.Sav.Context) is { Length: > 0 } n) names[f] = n;
    if (names.Count > 0) forms[sp] = Enumerable.Range(0, names.Keys.Max() + 1).Select(i => names.GetValueOrDefault(i, "")).ToArray();
}
File.WriteAllText(args[1], JsonSerializer.Serialize(new
{
    core = Reader.Core,
    names = text2.Species.Skip(1).Take(max),
    games = groups.Select((g, i) => new { name = string.Join(", ", g.V.Select(Reader.GameName).Distinct()), ids = g.V.Select(v => (int)v), gen = g.Sav.Generation, shiny = string.Concat(status[i].Skip(1)) }),
    forms,
}, opts));
foreach (var g in groups) Console.WriteLine($"{g.Type}: {string.Join(" & ", g.V.Select(Reader.GameName))}");
return 0;
