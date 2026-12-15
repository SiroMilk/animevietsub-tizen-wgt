/*
 * Cryptographically Verified Tizen .wgt Signer for AnimeVietsub TV
 * Fixes all 5 certificate/XML-DSig bugs present in upstream tizen.js:
 *   1) Packs the leaf RSA private key (NOT the CA private key) into author-fixed.p12
 *   2) Copies exact ASN.1 Issuer attributes from tizen-developer-ca.cer so ca.verify(leaf) passes
 *   3) Sets exact Tizen Studio leaf extensions (basicConstraints cA=false critical, keyUsage digitalSignature, extKeyUsage codeSigning)
 *   4) Keeps leaf validity strictly within Tizen Developers CA validity window (<= 2027-01-01)
 *   5) Wraps Base64 at 76 chars WITHOUT trailing blank lines (\n\n) when length % 76 === 0
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const TOOL_DIR = path.join(os.homedir(), '.tizenjs-tool');
const CERT_ROOT = path.join(os.homedir(), 'share', '.tizen-cert');
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');

const forge = require(path.join(TOOL_DIR, 'node_modules', 'node-forge'));
const JSZip = require(path.join(TOOL_DIR, 'node_modules', 'jszip'));
const { DOMParser } = require(path.join(TOOL_DIR, 'node_modules', '@xmldom', 'xmldom'));
const ExclusiveCanonicalization = require(path.join(TOOL_DIR, 'src', 'xml-c14n.js'));

const AUTHOR_PROP_DIGEST = 'aXbSAVgmAz0GsBUeZ1UmNDRrxkWhDUVGb45dZcNRq429wX3X+x6kaXT3NdNDTSNVTU+ypkysPMGvQY10fG1EWQ==';
const DIST_PROP_DIGEST = '/r5npk2VVA46QFJnejgONBEh4BWtjrtu9x/IFeLksjWyGmB/cMWKSJWQl7aU3YRQRZ3AesG8gF7qGyvKX9Snig==';

function wrapBase64(b64) {
  const clean = String(b64 || '').replace(/\s+/g, '');
  return clean.replace(/(.{76})(?!$)/g, '$1\n');
}

function createReferenceXml(data, uri) {
  const hashBase64 = uri === '#prop'
    ? data
    : crypto.createHash('sha512').update(data).digest('base64');

  const transform =
    '<Transforms>\n' +
    '<Transform Algorithm="http://www.w3.org/2006/12/xml-c14n11"></Transform>\n' +
    '</Transforms>\n';

  return (
    `<Reference URI="${uri}">\n` +
    (uri === '#prop' ? transform : '') +
    '<DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha512"></DigestMethod>\n' +
    `<DigestValue>${wrapBase64(hashBase64)}</DigestValue>\n` +
    '</Reference>\n'
  );
}

function buildSignatureXml(id, files, p12) {
  let references = '';
  for (const file of files) {
    references += createReferenceXml(file.data, file.uri);
  }
  references += createReferenceXml(id === 'AuthorSignature' ? AUTHOR_PROP_DIGEST : DIST_PROP_DIGEST, '#prop');

  let privateKeyPem = '';
  let keyInfo = '<KeyInfo>\n<X509Data>';
  for (const sc of p12.safeContents) {
    for (const bag of sc.safeBags) {
      if (bag.type === forge.pki.oids.certBag) {
        const pem = forge.pki.certificateToPem(bag.cert);
        const body = pem
          .replace(/-----BEGIN CERTIFICATE-----/g, '')
          .replace(/-----END CERTIFICATE-----/g, '')
          .replace(/\s+/g, '');
        keyInfo += `\n<X509Certificate>\n${wrapBase64(body)}\n</X509Certificate>`;
      } else if (bag.type === forge.pki.oids.pkcs8ShroudedKeyBag || bag.type === forge.pki.oids.keyBag) {
        privateKeyPem = forge.pki.privateKeyToPem(bag.key);
      }
    }
  }
  keyInfo += '\n</X509Data>\n</KeyInfo>\n';

  const signedInfo =
    '<SignedInfo>\n' +
    '<CanonicalizationMethod Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"></CanonicalizationMethod>\n' +
    '<SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha512"></SignatureMethod>\n' +
    references +
    '</SignedInfo>\n';

  const signWrapper = `<Signature xmlns="http://www.w3.org/2000/09/xmldsig#">${signedInfo}</Signature>`;
  const doc = new DOMParser().parseFromString(signWrapper, 'text/xml');
  const c14n = new ExclusiveCanonicalization().process(doc.documentElement.firstChild, {
    defaultNsForPrefix: { ds: 'http://www.w3c.org/2000/09/xmldsig#' }
  });

  const sigBase64 = crypto.createSign('RSA-SHA512').update(c14n).sign(privateKeyPem, 'base64');
  const role = id === 'AuthorSignature' ? 'author' : 'distributor';

  return (
    `<Signature xmlns="http://www.w3.org/2000/09/xmldsig#" Id="${id}">\n` +
    signedInfo +
    `<SignatureValue>\n${wrapBase64(sigBase64)}\n</SignatureValue>\n` +
    keyInfo +
    '<Object Id="prop">' +
    '<SignatureProperties xmlns:dsp="http://www.w3.org/2009/xmldsig-properties">' +
    `<SignatureProperty Id="profile" Target="#${id}">` +
    '<dsp:Profile URI="http://www.w3.org/ns/widgets-digsig#profile"></dsp:Profile>' +
    '</SignatureProperty>' +
    `<SignatureProperty Id="role" Target="#${id}">` +
    `<dsp:Role URI="http://www.w3.org/ns/widgets-digsig#role-${role}"></dsp:Role>` +
    '</SignatureProperty>' +
    `<SignatureProperty Id="identifier" Target="#${id}">` +
    '<dsp:Identifier></dsp:Identifier>' +
    '</SignatureProperty>' +
    '</SignatureProperties></Object>\n' +
    '</Signature>\n'
  );
}

function createFixedAuthorP12(password) {
  const caKeyPem = fs.readFileSync(path.join(CERT_ROOT, 'developer', 'tizen-developer-ca-privatekey.pem'), 'utf8');
  const caCertPem = fs.readFileSync(path.join(CERT_ROOT, 'developer', 'tizen-developer-ca.cer'), 'utf8');
  const caPrivKey = forge.pki.decryptRsaPrivateKey(caKeyPem, 'tizencertificatefordevelopercaroqkfwk');
  const caCert = forge.pki.certificateFromPem(caCertPem);

  const keys = forge.pki.rsa.generateKeyPair(1024);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = '01' + crypto.randomBytes(8).toString('hex');
  cert.validity.notBefore = new Date('2024-06-25T00:00:00Z');
  cert.validity.notAfter = new Date('2027-01-01T00:00:00Z');

  cert.setSubject([
    { name: 'countryName', value: 'VN' },
    { name: 'commonName', value: 'SiroMilk' }
  ]);
  cert.setIssuer(caCert.subject.attributes);
  cert.setExtensions([
    { name: 'basicConstraints', cA: false, critical: true },
    { name: 'keyUsage', digitalSignature: true },
    { name: 'extKeyUsage', codeSigning: true }
  ]);

  cert.sign(caPrivKey, forge.md.sha512.create());
  if (!caCert.verify(cert)) {
    throw new Error('CA failed to verify generated leaf author certificate');
  }

  const p12Asn1 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert, caCert], password, {
    generateLocalKeyId: true,
    friendlyName: 'UserCertificate'
  });
  return Buffer.from(forge.asn1.toDer(p12Asn1).getBytes(), 'binary');
}

function loadP12(buf, password) {
  const asn1 = forge.asn1.fromDer(forge.util.createBuffer(buf));
  return forge.pkcs12.pkcs12FromAsn1(asn1, false, password);
}

async function signWgt(inputWgt, outputWgt, authorP12Buf, authorPwd, distP12Path) {
  const authorKey = loadP12(authorP12Buf, authorPwd);
  const distKey = loadP12(fs.readFileSync(distP12Path), 'tizenpkcs12passfordsigner');

  const zip = await JSZip.loadAsync(fs.readFileSync(inputWgt));
  const names = Object.keys(zip.files).sort();
  const files = [];
  for (const filename of names) {
    const f = zip.files[filename];
    if (f.dir) continue;
    if (filename === 'author-signature.xml' || filename === 'signature1.xml') continue;
    const data = await f.async('nodebuffer');
    files.push({ uri: encodeURIComponent(filename), data });
  }

  const authorXml = buildSignatureXml('AuthorSignature', files, authorKey);
  const withAuthor = [{ uri: 'author-signature.xml', data: Buffer.from(authorXml, 'utf8') }].concat(files);

  const distXml = buildSignatureXml('DistributorSignature', withAuthor, distKey);
  const signedFiles = [{ uri: 'signature1.xml', data: Buffer.from(distXml, 'utf8') }].concat(withAuthor);

  const outZip = new JSZip();
  for (const f of signedFiles) {
    outZip.file(decodeURIComponent(f.uri), f.data);
  }
  const outBuf = await outZip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  fs.writeFileSync(outputWgt, outBuf);
}

async function verifySignedWgt(wgtPath) {
  const zip = await JSZip.loadAsync(fs.readFileSync(wgtPath));
  const propDigests = {
    'author-signature.xml': AUTHOR_PROP_DIGEST,
    'signature1.xml': DIST_PROP_DIGEST
  };

  for (const sigFile of ['author-signature.xml', 'signature1.xml']) {
    if (!zip.files[sigFile]) throw new Error('Missing ' + sigFile);
    const xml = await zip.files[sigFile].async('string');
    if (/\n\n/.test(xml)) {
      throw new Error(sigFile + ': contains blank line (\\n\\n) inside XML signature');
    }

    const sigValM = xml.match(/<SignatureValue>([\s\S]*?)<\/SignatureValue>/);
    const signedInfoM = xml.match(/<SignedInfo>[\s\S]*?<\/SignedInfo>/);
    const certs = [...xml.matchAll(/<X509Certificate>([\s\S]*?)<\/X509Certificate>/g)].map(m => m[1].replace(/\s+/g, ''));
    if (certs.length < 2) throw new Error(sigFile + ': expected >=2 certs in chain');

    const refs = [...signedInfoM[0].matchAll(/<Reference URI="([^"]+)">[\s\S]*?<DigestValue>([\s\S]*?)<\/DigestValue>/g)];
    for (const r of refs) {
      const uri = r[1];
      const expected = r[2].replace(/\s+/g, '');
      if (uri === '#prop') {
        if (expected !== propDigests[sigFile]) throw new Error(sigFile + ': #prop digest mismatch');
      } else {
        const entryName = decodeURIComponent(uri);
        if (!zip.files[entryName]) throw new Error(sigFile + ': referenced file missing: ' + entryName);
        const bytes = await zip.files[entryName].async('nodebuffer');
        const actual = crypto.createHash('sha512').update(bytes).digest('base64');
        if (actual !== expected) throw new Error(sigFile + ': digest mismatch for ' + entryName);
      }
    }

    const signWrapper = `<Signature xmlns="http://www.w3.org/2000/09/xmldsig#">${signedInfoM[0]}</Signature>`;
    const doc = new DOMParser().parseFromString(signWrapper, 'text/xml');
    const c14n = new ExclusiveCanonicalization().process(doc.documentElement.firstChild, {
      defaultNsForPrefix: { ds: 'http://www.w3c.org/2000/09/xmldsig#' }
    });
    const sigBuf = Buffer.from(sigValM[1].replace(/\s+/g, ''), 'base64');
    const leafPem = '-----BEGIN CERTIFICATE-----\n' + certs[0].match(/.{1,64}/g).join('\n') + '\n-----END CERTIFICATE-----';
    const caPem = '-----BEGIN CERTIFICATE-----\n' + certs[1].match(/.{1,64}/g).join('\n') + '\n-----END CERTIFICATE-----';
    const leaf = forge.pki.certificateFromPem(leafPem);
    const ca = forge.pki.certificateFromPem(caPem);

    const sigOk = crypto.createVerify('RSA-SHA512').update(c14n).verify(forge.pki.publicKeyToPem(leaf.publicKey), sigBuf);
    const chainOk = ca.verify(leaf);
    if (!sigOk) throw new Error(sigFile + ': RSA-SHA512 signature verification FAILED against cert[0]');
    if (!chainOk) throw new Error(sigFile + ': CA chain verification FAILED');
    console.log(`[CRYPTO PASS] ${path.basename(wgtPath)} :: ${sigFile} | refs=${refs.length} | leafSig=OK | caChain=OK | noBlankLines=OK`);
  }
}

async function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const pwd = 'avstvsign';
  const authorPath = path.join(TOOL_DIR, 'author-fixed.p12');
  if (!fs.existsSync(authorPath)) {
    throw new Error('REQUIRED persistent author certificate missing: ' + authorPath + ' (refusing to generate a new certificate to protect overwrite installs)');
  }
  const authorBuf = fs.readFileSync(authorPath);
  console.log('Reusing locked persistent author certificate:', authorPath);

  const rawWgt = path.join(DIST_DIR, 'AnimeVietsubTV-' + pkg.version + '.wgt');
  if (!fs.existsSync(rawWgt)) {
    throw new Error('Missing raw WGT build: ' + rawWgt + ' (run npm run build first)');
  }
  const outOld = path.join(DIST_DIR, 'AnimeVietsubTV.wgt');
  const outNew = path.join(DIST_DIR, 'AnimeVietsubTV-Tizen7Plus.wgt');

  const distOld = path.join(CERT_ROOT, 'distributor', 'sdk-public', 'tizen-distributor-signer.p12');
  const distNew = path.join(CERT_ROOT, 'distributor', 'sdk-public', 'tizen-distributor-signer-new.p12');

  await signWgt(rawWgt, outOld, authorBuf, pwd, distOld);
  await verifySignedWgt(outOld);

  await signWgt(rawWgt, outNew, authorBuf, pwd, distNew);
  await verifySignedWgt(outNew);

  fs.copyFileSync(outOld, '/storage/emulated/0/Download/AnimeTV2.wgt');
  fs.copyFileSync(outOld, '/storage/emulated/0/Download/AnimeTV2-v' + pkg.version + '.wgt');
  fs.copyFileSync(outOld, '/storage/emulated/0/Download/AnimeVietsubTV.wgt');
  console.log('Copied verified signed WGT (v' + pkg.version + ') -> /storage/emulated/0/Download/AnimeTV2.wgt & AnimeTV2-v' + pkg.version + '.wgt');
}

main().catch((e) => {
  console.error('SIGN FAILED:', e);
  process.exit(1);
});
