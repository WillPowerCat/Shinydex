using System.Text.Json;
using System.Text.RegularExpressions;
using System.Text.Json.Serialization;
using PKHeX.Core;

namespace Shinydex;

public sealed record ShinyMon(string Key, int Species, int Form, int Gender, string Name, string? FormName, string? Nickname, int Level,
    string Game, int GameId, int Gen, string Trainer, string TrainerId, bool Mine, string? Met, string? Place, int MetLevel,
    string? Ball, string? Nature, string? Ability, string? Language, string? Mark, bool Egg, string Where, string Raw, string Context);
public sealed record SaveInfo(string Id, string Game, int GameId, int Gen, string Trainer, string TrainerId, string Play, int PlayMinutes, string? Started, List<ShinyMon> Shinies);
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
    public static string Core => typeof(PKM).Assembly.GetName().Version!.ToString(3);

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
            $"{sav.PlayedHours}:{sav.PlayedMinutes:00}", sav.PlayedHours * 60 + sav.PlayedMinutes, Started(sav), found);
    }

    public static ShinyMon? Parse(byte[] raw, string context)
        => Enum.TryParse<EntityContext>(context, out var ctx) && EntityFormat.GetFromBytes(raw, ctx) is { } pk ? Read(pk, "", null) : null;

    private static ShinyMon Read(PKM pk, string where, SaveFile? sav)
    {
        var form = ShowdownParsing.GetStringFromForm(pk.Form, Text, pk.Species, pk.Context);
        var place = pk.MetLocation == 0 ? null : GameInfo.GetLocationName(false, pk.MetLocation, pk.Format, pk.Generation, pk.Version);
        var version = pk.Version == 0 && sav is not null ? sav.Version : pk.Version;
        return new ShinyMon(Key(pk), pk.Species, pk.Form, pk.Gender, Text.Species[pk.Species], Blank(form), pk.IsNicknamed ? pk.Nickname : null,
            pk.CurrentLevel, GameName(version), (int)version, pk.Generation, pk.OriginalTrainerName, TrainerId(pk, pk.Generation),
            sav is not null && pk.ID32 == sav.ID32 && pk.OriginalTrainerName == sav.OT,
            pk.MetDate?.ToString("yyyy-MM-dd"), Blank(place), pk.MetLevel,
            pk.Format > 2 ? At(Text.balllist, pk.Ball) : null, pk.Format > 2 ? At(Text.Natures, (int)pk.Nature) : null,
            pk.Format > 2 ? At(Text.Ability, pk.Ability) : null, ((LanguageID)pk.Language).ToString(),
            pk.Format >= 8 ? (pk.ShinyXor == 0 ? "Square" : "Star") : null, pk.IsEgg, where,
            Convert.ToBase64String(Bytes(pk)), pk.Context.ToString());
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

    public static string GameName(GameVersion v) => At(Text.gamelist, (int)v) is { } n ? Regex.Replace(n, @" ?\[\w+\]", "") : v.ToString();
    private static string? At(IReadOnlyList<string> list, int i) => i >= 0 && i < list.Count ? Blank(list[i]) : null;
    private static string? Blank(string? s) => string.IsNullOrWhiteSpace(s) || s.StartsWith('—') || s == "(None)" ? null : s;
}
