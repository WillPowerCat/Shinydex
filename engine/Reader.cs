using System.Text.Json;
using System.Text.RegularExpressions;
using System.Text.Json.Serialization;
using PKHeX.Core;

namespace Shinydex;

public sealed record ShinyMon(string Key, int Species, int Form, int Gender, string Name, string? FormName, string? Nickname, int Level,
    string Game, int GameId, int Gen, string Trainer, string TrainerId, bool Mine, string? Met, string? Place, string? Origin, int MetLevel,
    string? Ball, string? Nature, string? Ability, string? Language, string? Mark, bool Egg, string Where, string Raw, string Context, Detail Detail);
public sealed record SaveInfo(string Id, string Game, int GameId, int Gen, string Trainer, string TrainerId, string Play, int PlayMinutes, string? Started, List<string[]> Facts, List<ShinyMon> Shinies);
public sealed record EngineInfo(string Core);

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase, DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull)]
[JsonSerializable(typeof(SaveInfo))]
[JsonSerializable(typeof(ShinyMon))]
[JsonSerializable(typeof(EngineInfo))]
public partial class Json : JsonSerializerContext;

/// <summary>The only code that touches PKHeX. Reads saves, never writes them.</summary>
public static class Reader
{
    private static readonly GameStrings Text = GameInfo.GetStrings("en");
    /// <summary>Raise this when the reader learns to show more, so stored Pokémon are read again from their kept bytes.</summary>
    private const int Revision = 3;
    public static string Core => typeof(PKM).Assembly.GetName().Version!.ToString(3);
    public static string Version => $"{Core}+{Revision}";

    public static SaveInfo? Scan(byte[] data)
    {
        if (!SaveUtil.TryGetSaveFile(data, out var sav))
            return null;
        var found = new List<ShinyMon>();
        var seen = new Dictionary<string, int>();
        void Add(PKM pk, string where)
        {
            if (pk.Species == 0 || pk.Species > sav.MaxSpeciesID || !pk.IsShiny || string.IsNullOrWhiteSpace(pk.OriginalTrainerName))
                return;
            var s = Read(pk, where, sav);
            var n = seen[s.Key] = seen.GetValueOrDefault(s.Key) + 1;
            found.Add(n == 1 ? s : s with { Key = $"{s.Key}-{n}" }); // clones stay separate
        }
        if (sav.HasParty)
            foreach (var pk in sav.PartyData)
                Add(pk, "Party");
        if (sav.HasBox)
            for (int b = 0; b < sav.BoxCount; b++)
                for (int i = 0; i < sav.BoxSlotCount; i++)
                    Add(sav.GetBoxSlotAtIndex(b, i), $"Box {b + 1}, slot {i + 1}");
        foreach (var pk in sav.GetExtraPKM())
            Add(pk, "Elsewhere in the save");

        var id = $"{(int)sav.Context}-{sav.Version}-{sav.ID32:X8}-{sav.OT}";
        return new SaveInfo(id, GameName(sav.Version), (int)sav.Version, sav.Generation, sav.OT, TrainerId(sav, sav.Generation),
            $"{sav.PlayedHours}:{sav.PlayedMinutes:00}", sav.PlayedHours * 60 + sav.PlayedMinutes, Started(sav), Facts(sav), found);
    }

    public static ShinyMon? Parse(byte[] raw, string context)
        => Enum.TryParse<EntityContext>(context, out var ctx) && EntityFormat.GetFromBytes(raw, ctx) is { } pk ? Read(pk, "", null) : null;

    private static ShinyMon Read(PKM pk, string where, SaveFile? sav)
    {
        var form = ShowdownParsing.GetStringFromForm(pk.Form, Text, pk.Species, pk.Context);
        var place = pk.MetLocation == 0 && pk is not { Format: 3, Version: not GameVersion.CXD } ? null : GameInfo.GetLocationName(false, pk.MetLocation, pk.Format, pk.Generation, pk.Version);
        if (pk is CK3 or XK3 && place?.Split(" / ") is { Length: > 1 } both) place = both.FirstOrDefault(p => p.Contains(pk is CK3 ? "(C)" : "(XD)")) ?? place; // the two games share numbers
        var origin = Origin(pk.MetLocation, pk.Format, pk.Generation, pk.Version, place);
        var version = sav is not null && (pk.Version == 0 || pk.Format <= 2) ? sav.Version : pk.Version; // the oldest games do not mark their Pokémon
        return new ShinyMon(Key(pk), pk.Species, pk.Form, pk.Gender, Text.Species[pk.Species], Blank(form), pk.IsNicknamed ? pk.Nickname : null,
            pk.CurrentLevel, GameName(version), (int)version, pk.Generation, pk.OriginalTrainerName, TrainerId(pk, pk.Generation),
            sav is not null && pk.ID32 == sav.ID32 && pk.OriginalTrainerName == sav.OT,
            pk.MetDate?.ToString("yyyy-MM-dd"), Blank(place), origin, pk.MetLevel,
            pk.Format > 2 ? At(Text.balllist, pk.Ball) : null, pk.Format > 2 ? At(Text.Natures, (int)pk.Nature) : null,
            pk.Format > 2 ? At(Text.Ability, pk.Ability) : null, ((LanguageID)pk.Language).ToString(),
            pk.Format >= 8 ? (pk.ShinyXor == 0 ? "Square" : "Star") : null, pk.IsEgg, where,
            Convert.ToBase64String(Bytes(pk)), pk.Context.ToString(), Details.Of(pk));
    }

    /// <summary>
    /// What a met location says when it is not a spot in the game: event, npc, trade, old, home, go, pelago, link, raid, egg or unknown. Null for a real place.
    /// Games keep these in number ranges of their own. Within the 30000s the meaning differs by game, so the core's wording decides.
    /// </summary>
    public static string? Origin(ushort at, int format, int gen, GameVersion game, string? name)
    {
        var n = name ?? "";
        bool Has(string s) => n.Contains(s, StringComparison.OrdinalIgnoreCase);
        if (game == GameVersion.GO) return "go";
        if (format == 1) return null;
        if (format == 2) return at switch { 0 => null, 127 => "event", 126 => "unknown", _ => null };
        if (format == 3) return at switch { 253 => "egg", 254 => "npc", 255 => "event", _ => null };
        if (format == 4)
            return gen == 3 ? "old" : at switch { 0 or 2010 => "unknown", 2001 => "npc", 2002 => "trade", >= 2003 and <= 2008 => "old", >= 3000 => "event", >= 2000 => "egg", _ => null };
        if (at is >= 59900 and <= 60000) return "home"; // a visitor whose place this game cannot name
        return (at / 10000) switch
        {
            4 or 5 => "event",
            6 => at == 65535 ? "unknown" : "egg",
            3 => Has("NPC") ? "npc" : Has("Link Trade") ? "trade" : Has("Pokémon GO") ? "go" : Has("HOME") ? "home" : Has("Pelago") ? "pelago" : Has("picnic") ? "egg" : Has("cavern") ? "raid"
                : Has("Pokémon Link") || Has("Radar") ? "link" : Has("region") || Has("distant") || Has("Transfer") || gen < 5 ? "old" : "unknown",
            _ => at == 0 || Has("Faraway place") || Has("Mystery Zone") ? "unknown" : null,
        };
    }

    private static List<string[]> Facts(SaveFile sav)
    {
        var rows = new List<string[]>();
        void Add(string label, Func<string?> value) { try { if (value() is { Length: > 0 } v) rows.Add([label, v]); } catch (Exception) { } } // some games lack some of these
        Add("Secret ID", () => sav.Generation < 3 ? null : sav.Generation >= 7 ? sav.GetTrainerSID7().ToString("0000") : sav.SID16.ToString("00000"));
        Add("Species caught", () => sav.HasPokeDex && sav.CaughtCount > 0 ? sav.CaughtCount.ToString("N0") : null);
        Add("Species seen", () => sav.HasPokeDex && sav.SeenCount > 0 ? sav.SeenCount.ToString("N0") : null);
        Add("Pokémon in boxes", () => sav.HasBox ? sav.BoxData.Count(p => p.Species != 0).ToString("N0") : null);
        Add("Money", () => sav.Money > 0 ? sav.Money.ToString("N0") : null);
        Add("Language", () => sav.Language > 0 ? ((LanguageID)sav.Language).ToString() : null);
        return rows;
    }

    private static byte[] Bytes(PKM pk) { var b = new byte[pk.SIZE_STORED]; pk.WriteDecryptedDataStored(b); return b; }

    // Survives evolution, box moves and transfers. Gen 1-2 have no unique number, so use the DVs and evolution family.
    private static string Key(PKM pk) => pk is GBPKM gb
        ? $"gb-{gb.TID16:X4}-{gb.DV16:X4}-{EvolutionTree.GetEvolutionTree(pk.Context).GetBaseSpeciesForm(pk.Species, pk.Form).Species}-{pk.OriginalTrainerName}"
        : $"{pk.ID32:X8}-{pk.EncryptionConstant:X8}";

    private static string TrainerId(ITrainerID32 t, int gen) => gen >= 7 ? t.GetTrainerTID7().ToString("000000") : t.TID16.ToString("00000");

    // Most games count from 2000, newer ones from 1970. Take whichever gives a real date.
    private static string? Started(SaveFile sav)
    {
        if (sav.SecondsToStart == 0) return null;
        foreach (var epoch in new[] { 2000, 1970 })
        {
            var d = new DateTime(epoch, 1, 1).AddSeconds(sav.SecondsToStart);
            if (d.Year >= 2006 && d <= DateTime.UtcNow.AddDays(1)) return d.ToString("yyyy-MM-dd");
        }
        return null;
    }

    public static string GameName(GameVersion v) => At(Text.gamelist, (int)v) is { } n ? Regex.Replace(n, @" ?\[\w+\]", "") : Group(v);
    // Saves of paired games can look alike, so PKHeX may only know "Gold or Silver".
    private static string Group(GameVersion v) => Enum.GetValues<GameVersion>().Distinct().Where(x => At(Text.gamelist, (int)x) is not null && v.Contains(x)).Select(GameName).Distinct().ToArray() is { Length: > 0 } a ? string.Join("/", a) : v.ToString();
    private static string? At(IReadOnlyList<string> list, int i) => i >= 0 && i < list.Count ? Blank(list[i]) : null;
    private static string? Blank(string? s) => string.IsNullOrWhiteSpace(s) || s.StartsWith('—') || s == "(None)" ? null : s;
}
