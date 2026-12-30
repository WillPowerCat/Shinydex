using System.Reflection;
using System.Text.RegularExpressions;
using PKHeX.Core;

namespace Shinydex;

public sealed record StatLine(string Name, int Iv, int Ev, int Value, bool Trained);
public sealed record MoveLine(string Name, string Type, int Pp);
/// <summary>A titled list of label and value. The page shows these as they come, so new ones need no page changes.</summary>
public sealed record Section(string Title, List<string[]> Rows);
public sealed record Detail(string IvName, int IvMax, string? EvName, int EvMax, List<StatLine> Stats, int Up, int Down, string[] Types,
    string? Item, List<MoveLine> Moves, string? Handler, List<Section> Sections);

/// <summary>
/// Everything a Pokémon holds beyond its identity. PKHeX describes each game's extra features as interfaces, so this reads whichever ones the
/// Pokémon has. Features named in <see cref="Known"/> get a friendly label. A feature that a newer core adds is still shown, under its own name.
/// </summary>
public static class Details
{
    private static readonly GameStrings Text = GameInfo.GetStrings("en");
    private static readonly RibbonStrings Ribbons = new(Text.ribbons);
    private const string Now = "In this game", Life = "Its story", Contest = "Contest", Ids = "Numbers", New = "Also recorded";

    // Interface -> null when it is covered elsewhere or means nothing to a player, otherwise how to describe it.
    private static readonly Dictionary<string, Action<PKM, Add>?> Known = new()
    {
        ["IAlpha"] = (p, a) => a(Now, "Alpha", Yes(((IAlpha)p).IsAlpha)),
        ["INoble"] = (p, a) => a(Now, "Noble", Yes(((INoble)p).IsNoble)),
        ["IGigantamax"] = (p, a) => a(Now, "Can Gigantamax", Yes(((IGigantamax)p).CanGigantamax)),
        ["IDynamaxLevel"] = (p, a) => { var n = ((IDynamaxLevel)p).DynamaxLevel; if (n > 0 || p.Context == EntityContext.Gen8) a(Now, "Dynamax level", $"{n} of 10"); },
        ["ITeraType"] = (p, a) =>
        {
            var t = (ITeraType)p; string now = Tera(t.TeraType), first = Tera(t.TeraTypeOriginal);
            a(Now, "Tera type", now == first ? now : $"{now}, first {first}");
        },
        ["IScaledSize"] = (p, a) => { var s = (IScaledSize)p; a(Now, "Height", Size(s.HeightScalar)); a(Now, "Weight", Size(s.WeightScalar)); },
        ["IScaledSize3"] = (p, a) => a(Now, "Size", Size(((IScaledSize3)p).Scale)),
        ["IPlusRecord"] = (p, a) => a(Now, "Has Plus Moves", Yes(((IPlusRecord)p).GetMovePlusFlagAny())),
        ["ITechRecord"] = (p, a) => a(Now, "Has learned from records", Yes(((ITechRecord)p).GetMoveRecordFlagAny())),
        ["ISuperTrain"] = (p, a) => a(Now, "Super Training finished", Yes(((ISuperTrain)p).SuperTrainSupremelyTrained)),
        ["IShadowCapture"] = (p, a) => { var s = (IShadowCapture)p; if (s.ShadowID != 0) a(Now, "Shadow Pokémon", s.IsShadow ? "Not yet purified" : "Purified"); },
        ["IGroundTile"] = (p, a) => { var g = ((IGroundTile)p).GroundTile; if (g != 0) a(Life, "Met on", Words(g.ToString())); },
        ["ICaughtData2"] = (p, a) => a(Life, "Time of day", ((ICaughtData2)p).MetTimeOfDay switch { 1 => "Morning", 2 => "Day", 3 => "Night", _ => null }),
        ["ICombatPower"] = (p, a) => a(Now, "Combat Power", Num((uint)((ICombatPower)p).Stat_CP)),
        ["IObedienceLevel"] = (p, a) => a(Now, "Obeys from level", Num(((IObedienceLevel)p).ObedienceLevel)),
        ["IBattleVersion"] = (p, a) => { var v = ((IBattleVersion)p).BattleVersion; if (v != 0) a(Now, "Battle ready for", Reader.GameName(v)); },
        ["IRegionOrigin"] = (p, a) => { var r = (IRegionOrigin)p; if (r.Country != 0) { var (c, g) = GeoLocation.GetCountryRegionText(r.Country, r.Region, "en"); a(Life, "Console region", g is { Length: > 1 } && g != c ? $"{g}, {c}" : c); } },
        ["IGCRegion"] = (p, a) => a(Life, "Console region", Words(((IGCRegion)p).OriginalRegion.ToString())),
        ["IAffection"] = (p, a) => a(Life, "Affection", Num(((IAffection)p).OriginalTrainerAffection)),
        ["ISociability"] = (p, a) => a(Now, "Sociability", Num(((ISociability)p).Sociability)),
        ["IFavorite"] = (p, a) => a(Now, "Marked as favourite", Yes(((IFavorite)p).IsFavorite)),
        ["IHomeTrack"] = (p, a) => a(Life, "Has been in Pokémon HOME", Yes(((IHomeTrack)p).HasTracker)),
        ["IContestStats"] = (p, a) =>
        {
            var c = (IContestStats)p;
            foreach (var (n, v) in new[] { ("Cool", c.ContestCool), ("Beauty", c.ContestBeauty), ("Cute", c.ContestCute), ("Smart", c.ContestSmart), ("Tough", c.ContestTough), ("Sheen", c.ContestSheen) }) a(Contest, n, Num(v));
        },
        ["IMemoryOT"] = (p, a) => { var m = (IMemoryOT)p; a(Life, "Memory", Memory(p, p.OriginalTrainerName, m.OriginalTrainerMemory, m.OriginalTrainerMemoryIntensity, m.OriginalTrainerMemoryFeeling, m.OriginalTrainerMemoryVariable)); },
        ["IMemoryHT"] = (p, a) => { var m = (IMemoryHT)p; a(Life, "Memory with its new trainer", Memory(p, p.HandlingTrainerName, m.HandlingTrainerMemory, m.HandlingTrainerMemoryIntensity, m.HandlingTrainerMemoryFeeling, m.HandlingTrainerMemoryVariable)); },
        // Shown in the stats table
        ["IHyperTrain"] = null, ["IAwakened"] = null, ["IGanbaru"] = null, ["ISeparateIVs"] = null,
        // Identity, shown on the page already
        ["ITrainerID"] = null, ["ITrainerID16"] = null, ["ITrainerID32"] = null, ["ISpeciesForm"] = null, ["ILangNick"] = null, ["IVersion"] = null, ["IGeneration"] = null, ["IContext"] = null, ["IShiny"] = null, ["INature"] = null, ["ITrainerMemories"] = null,
        // Internal bookkeeping
        ["IHandlerLanguage"] = null, ["IHandlerUpdate"] = null, ["IFormArgument"] = null, ["IFullnessEnjoyment"] = null, ["IGeoTrack"] = null, ["ISanityChecksum"] = null, ["IAppliedMarkings"] = null, ["IMoveShop8"] = null, ["IMoveShop8Mastery"] = null,
        ["ISuperTrainRegimen"] = null, ["IScaledSizeAbsolute"] = null, ["IScaledSizeValue"] = null, ["IFatefulEncounter"] = null, ["IAppliedMarkings`1"] = null, ["IAppliedMarkings3"] = null, ["IAppliedMarkings4"] = null, ["IAppliedMarkings7"] = null, ["IPersonalType"] = null, ["IPokerusStatus"] = null, ["IStringConverter"] = null, ["ITrashIntrospection"] = null, ["ISpeciesFormReadOnly"] = null, ["IGameValueLimit"] = null,
    };
    private delegate void Add(string section, string label, string? value);

    /// <summary>Lets the build check see errors that the app steps over.</summary>
    public static Action<Exception>? Problem;
    private static readonly string[] Order = [Now, Life, "Ribbons and marks", Contest, New, Ids];

    public static Detail Of(PKM pk)
    {
        var sections = new List<Section>();
        void Put(string section, string label, string? value)
        {
            if (string.IsNullOrWhiteSpace(value)) return;
            var s = sections.Find(x => x.Title == section); if (s is null) sections.Add(s = new(section, []));
            s.Rows.Add([label, value]);
        }
        // One odd value must not hide everything else.
        void Try(Action f) { try { f(); } catch (Exception e) { Problem?.Invoke(e); } }

        foreach (var i in Features(pk.GetType()))
            if (Known.TryGetValue(i.Name, out var f)) { if (f is not null) Try(() => f(pk, Put)); }
            else foreach (var p in i.GetProperties()) Try(() => Put(New, Words(p.Name), Plain(p, pk)));

        if (pk.Format > 1) Put(Now, "Friendship", $"{pk.CurrentFriendship} of 255");
        if (pk.EXP > 0) Put(Now, "Experience", pk.EXP.ToString("N0"));
        if (pk.Format > 1) Put(Now, "Hidden Power", HiddenPowerType(pk));
        if (pk.IsPokerusInfected) Put(Now, "Pokérus", pk.IsPokerusCured ? "Had it" : "Has it now");
        if (pk.Characteristic >= 0) Put(Life, "Characteristic", At(Text.characteristics, pk.Characteristic));
        Try(() =>
        {
            if (pk.EggLocation != 0 && GameInfo.GetLocationName(true, pk.EggLocation, pk.Format, pk.Generation, pk.Version) is { Length: > 0 } egg) Put(Life, "Egg from", egg);
            if (pk.EggMetDate is { } d) Put(Life, "Egg received", d.ToString("yyyy-MM-dd"));
        });
        if (pk.FatefulEncounter) Put(Life, "Fateful encounter", "Yes");
        Try(() => { foreach (var r in RibbonNames(pk)) Put("Ribbons and marks", r, "✓"); });
        if (pk.Format > 2)
        {
            Put(Ids, "Personality value", pk.PID.ToString("X8")); if (pk.EncryptionConstant != pk.PID) Put(Ids, "Encryption constant", pk.EncryptionConstant.ToString("X8"));
            Put(Ids, "Secret ID", pk.Generation >= 7 ? pk.GetTrainerSID7().ToString("0000") : pk.SID16.ToString("00000")); Put(Ids, "Shiny value", pk.ShinyXor.ToString());
        }

        var (up, down) = pk.Format > 2 ? NatureEffect(pk) : (-1, -1);
        var types = new[] { pk.PersonalInfo.Type1, pk.PersonalInfo.Type2 }.Distinct().Select(t => TypeName(pk.Format <= 2 ? (byte)((MoveType)t).GetMoveTypeGeneration(pk.Format) : t)).ToArray();
        var item = pk.Format > 1 && pk.HeldItem > 0 ? At(Text.GetItemStrings(pk.Context, pk.Version), pk.HeldItem) : null;
        var (evName, evMax) = pk switch { IAwakened => ("Awakening", 200), IGanbaru => ("Effort level", 10), { Format: <= 2 } => ("Stat exp.", 65535), _ => ("EV", (int)pk.MaxEV) };
        return new Detail(pk.Format <= 2 ? "DV" : "IV", pk.MaxIV, evName, evMax, Stats(pk), up, down, types, item, Moves(pk),
            pk is { Format: >= 6, HandlingTrainerName.Length: > 0 } ? pk.HandlingTrainerName : null, [.. sections.OrderBy(x => Array.IndexOf(Order, x.Title))]);
    }

    /// <summary>The optional features this kind of Pokémon has, as PKHeX names them.</summary>
    public static IEnumerable<Type> Features(Type t) => t.GetInterfaces().Where(i => i.Namespace == "PKHeX.Core" && !i.Name.EndsWith("ReadOnly") && !i.Name.StartsWith("IRibbon")).OrderBy(i => i.Name, StringComparer.Ordinal);
    /// <summary>Features in this core that have no friendly label yet.</summary>
    public static string[] Unlabelled() => [.. typeof(PKM).Assembly.GetTypes().Where(t => t.IsSubclassOf(typeof(PKM)) && !t.IsAbstract).SelectMany(Features).Select(i => i.Name).Distinct().Where(n => !Known.ContainsKey(n)).Order()];

    private static List<StatLine> Stats(PKM pk)
    {
        var v = pk.GetStats(pk.PersonalInfo); var h = pk as IHyperTrain;
        int[] iv = [pk.IV_HP, pk.IV_ATK, pk.IV_DEF, pk.IV_SPA, pk.IV_SPD, pk.IV_SPE];
        int[] ev = pk switch { IAwakened a => [a.AV_HP, a.AV_ATK, a.AV_DEF, a.AV_SPA, a.AV_SPD, a.AV_SPE], IGanbaru g => [g.GV_HP, g.GV_ATK, g.GV_DEF, g.GV_SPA, g.GV_SPD, g.GV_SPE], _ => [pk.EV_HP, pk.EV_ATK, pk.EV_DEF, pk.EV_SPA, pk.EV_SPD, pk.EV_SPE] };
        int[] value = [v[0], v[1], v[2], v[4], v[5], v[3]]; // PKHeX keeps Speed fourth
        bool[] ht = h is null ? new bool[6] : [h.HT_HP, h.HT_ATK, h.HT_DEF, h.HT_SPA, h.HT_SPD, h.HT_SPE];
        string[] names = ["HP", "Attack", "Defense", pk.Format == 1 ? "Special" : "Sp. Atk", "Sp. Def", "Speed"];
        return [.. Enumerable.Range(0, 6).Where(i => pk.Format > 1 || i != 4).Select(i => new StatLine(names[i], iv[i], ev[i], value[i], ht[i]))];
    }
    private static (int, int) NatureEffect(PKM pk)
    {
        int n = (int)pk.StatAlignment; if (n >= 25 || n / 5 == n % 5) return (-1, -1);
        int[] row = [1, 2, 5, 3, 4]; return (row[n / 5], row[n % 5]); // games order these Attack, Defense, Speed, Sp. Atk, Sp. Def
    }
    private static List<MoveLine> Moves(PKM pk)
    {
        var list = new List<MoveLine>(); int[] ups = [pk.Move1_PPUps, pk.Move2_PPUps, pk.Move3_PPUps, pk.Move4_PPUps]; var i = 0;
        foreach (var m in pk.Moves) { var u = ups[i++]; if (m != 0) list.Add(new(At(Text.Move, m) ?? $"Move {m}", TypeName(MoveInfo.GetType(m, pk.Context)), pk.GetMovePP(m, u))); }
        return list;
    }
    private static string? HiddenPowerType(PKM pk) => pk.Format >= 8 ? null : At(Text.types, pk.HPType + 1);
    private static IEnumerable<string> RibbonNames(PKM pk) => RibbonInfo.GetRibbonInfo(pk).Where(r => r.HasRibbon || r.RibbonCount > 0).Select(r => Ribbons.GetNameSafe(r.Name, out var n) ? n : Words(r.Name["Ribbon".Length..]));
    private static string? Memory(PKM pk, string trainer, byte memory, byte intensity, byte feeling, ushort variable)
    {
        if (memory == 0 || At(Text.memories, memory) is not { } text || trainer.Length == 0) return null;
        var gen = pk.Format >= 8 ? 8 : 6; var lists = new MemoryStrings(Text); var type = Memories.GetMemoryArgType(memory, gen);
        var what = lists.GetArgumentStrings(type, gen).Find(c => c.Value == variable)?.Text ?? "";
        var feel = lists.GetMemoryFeelings(gen); var how = lists.GetMemoryQualities();
        return string.Format(text, Text.Species[pk.Species], trainer, what, feeling < feel.Length ? feel[feeling] : "", intensity < how.Length ? how[intensity] : "");
    }

    private static string? Plain(PropertyInfo p, PKM pk) => p.GetIndexParameters().Length > 0 || !p.CanRead ? null : p.GetValue(pk) switch
    {
        true => "Yes", false or null => null, string s => s, Enum e => Convert.ToInt64(e) == 0 ? null : Words(e.ToString()),
        float f => f == 0 ? null : f.ToString("0.##"), IConvertible c when c is not char && Convert.ToDecimal(c) is var d => d == 0 ? null : d.ToString("N0"), _ => null,
    };
    private static string Tera(MoveType t) => TypeName((byte)t);
    private static string TypeName(byte t) => t == 99 ? "Stellar" : At(Text.types, t) ?? "Unknown";
    private static string Size(byte v) => $"{PokeSizeDetailedUtil.GetSizeRating(v)} ({v} of 255)";
    private static string? Yes(bool b) => b ? "Yes" : null;
    private static string? Num(uint n) => n == 0 ? null : n.ToString("N0");
    private static string Words(string s) { s = Regex.Replace(s, "(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])|_", " "); return s[..1] + s[1..].ToLowerInvariant(); }
    private static string? At(IReadOnlyList<string> list, int i) => i >= 0 && i < list.Count && !string.IsNullOrWhiteSpace(list[i]) ? list[i] : null;
}
