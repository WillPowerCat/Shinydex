using System.Runtime.InteropServices.JavaScript;
using System.Text.Json;
using PKHeX.Core;
using Shinydex;

// Browser .NET has no AES or MD5, and several games need them.
RuntimeCryptographyProvider.Aes = new BcAes();
RuntimeCryptographyProvider.Md5 = new BcMd5();

public partial class Bridge
{
    [JSExport] internal static string Info() => JsonSerializer.Serialize(new EngineInfo(Reader.Version), Json.Default.EngineInfo);
    [JSExport] internal static string? Scan(byte[] data) => Reader.Scan(data) is { } s ? JsonSerializer.Serialize(s, Json.Default.SaveInfo) : null;
    [JSExport] internal static string? Parse(byte[] raw, string context) => Reader.Parse(raw, context) is { } s ? JsonSerializer.Serialize(s, Json.Default.ShinyMon) : null;
}
