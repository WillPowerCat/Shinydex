using System.Security.Cryptography; using PKHeX.Core; using Org.BouncyCastle.Crypto; using Org.BouncyCastle.Crypto.Digests; using Org.BouncyCastle.Crypto.Engines; using Org.BouncyCastle.Crypto.Modes; using Org.BouncyCastle.Crypto.Parameters;
sealed class BcMd5 : IMd5Provider { public void HashData(ReadOnlySpan<byte> s, Span<byte> d){ var m=new MD5Digest(); m.BlockUpdate(s); m.DoFinal(d);} }
sealed class BcAes : IAesCryptographyProvider {
  public IAesCryptographyProvider.IAes Create(byte[] key, CipherMode mode, PaddingMode padding, byte[]? iv=null)=>new S(key,iv);
  sealed class S(byte[] k, byte[]? iv):IAesCryptographyProvider.IAes {
    void Run(bool enc,bool cbc,ReadOnlySpan<byte> i,Span<byte> o){ IBlockCipherMode c=cbc?new CbcBlockCipher(new AesEngine()):new EcbBlockCipher(new AesEngine()); ICipherParameters p=new KeyParameter(k); if(cbc)p=new ParametersWithIV(p,iv??new byte[16]); c.Init(enc,p); var src=i.ToArray(); for(int x=0;x<src.Length;x+=16)c.ProcessBlock(src.AsSpan(x),o[x..]); }
    public void EncryptEcb(ReadOnlySpan<byte> a,Span<byte> b)=>Run(true,false,a,b); public void DecryptEcb(ReadOnlySpan<byte> a,Span<byte> b)=>Run(false,false,a,b);
    public void EncryptCbc(ReadOnlySpan<byte> a,Span<byte> b)=>Run(true,true,a,b); public void DecryptCbc(ReadOnlySpan<byte> a,Span<byte> b)=>Run(false,true,a,b); public void Dispose(){} } }
