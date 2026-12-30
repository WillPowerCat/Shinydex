using System.Collections;
using System.Reflection;
using PKHeX.Core;

/// Every met location in the core's encounter tables, by game. Found by reflection, so a new game's tables are included.
static class Places
{
    public static SortedDictionary<string, SortedSet<string>> All()
    {
        var found = new SortedDictionary<string, SortedSet<string>>(StringComparer.Ordinal);
        const BindingFlags any = BindingFlags.Static | BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic;
        foreach (var t in typeof(PKM).Assembly.GetTypes().Where(t => t.Name.StartsWith("Encounters") && !t.ContainsGenericParameters))
            foreach (var f in t.GetFields(BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic))
                if (typeof(IEnumerable).IsAssignableFrom(f.FieldType) && f.GetValue(null) is IEnumerable list) foreach (var x in list) if (x is not null) Add(x);
        return found;

        void Add(object x)
        {
            var type = x.GetType();
            object? Get(string n) => type.GetProperty(n, any)?.GetValue(x) ?? type.GetField(n, any)?.GetValue(x);
            var locations = type.GetField("Locations", any)?.GetValue(x) as byte[] ?? [];
            var one = Get("Location"); if (one is null && locations.Length == 0) return;
            var version = Get("Version") as GameVersion? ?? (type.Name.EndsWith("8a") ? GameVersion.PLA : type.Name.EndsWith("9a") ? GameVersion.ZA : type.Name.EndsWith('9') ? GameVersion.SV : type.Name.Contains("8") ? GameVersion.SWSH : default);
            var ids = locations.Select(b => (int)b).ToHashSet(); if (one is not null) ids.Add(Convert.ToInt32(one));
            foreach (var v in Enum.GetValues<GameVersion>().Distinct().Where(v => v == version || version.Contains(v)))
            {
                if (GameInfo.Strings.gamelist.ElementAtOrDefault((int)v) is not { Length: > 0 }) continue;
                var gen = v.Generation; if (gen < 2) continue; if (gen == 2) ids.Remove(0);
                foreach (var id in ids)
                    if (GameInfo.GetLocationName(false, (ushort)id, gen, gen, v) is { Length: > 0 } name && Shinydex.Reader.Origin((ushort)id, gen, gen, v, name) is null)
                    { var g = Shinydex.Reader.GameName(v); if (!found.TryGetValue(g, out var set)) found[g] = set = new(StringComparer.Ordinal); set.Add(name); }
            }
        }
    }
}
