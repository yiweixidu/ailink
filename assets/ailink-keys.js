/* AILINK signing keys — the one file to edit when going live.
 *
 * Every signed document (certificate, pre-registration) names the key that
 * signed it by its `kid`. Listing several keys here is what makes rotation
 * possible: retire a key and documents it already signed keep verifying,
 * while new documents are signed with the new one.
 *
 * TO GO LIVE:
 *   1.  python tools/sign.py --keygen --kid 2027a
 *       It prints a public key and writes the private half to
 *       tools/keys/2027a.json. Keep that off the web server and out of git.
 *   2.  Add it below with status "active". LEAVE THE DEMO KEY AS IT IS: a
 *       document names its key by kid, so both are matched independently.
 *       The site publishes demo-signed samples, and the verifier pages load
 *       them from a button; revoking or deleting this key would show every
 *       visitor "revoked" instead of "demonstration only".
 *   3.  Re-run `python tools/build.py` and publish dist/.
 *
 * While a document's key has status "demo", the verifier refuses to call it
 * valid, however good the signature is: the private half of the demo key
 * ships with this site, so anyone can forge one. That refusal is deliberate.
 */
window.AILINK_KEYS = {
  keys: [
    {
      kid: "demo",
      alg: "Ed25519",
      public: "g0sKgeJv8EBgo8p4ZaROXiLzuQj+MZrRd8AjXP8V0ns=",
      status: "demo",
      not_before: null,
      not_after: null
    },
    {
      kid: "2026a",
      alg: "Ed25519",
      public: "HYT5F8hT+YcdTrcGECYrcxRww26SITeoBZu2vLWIokg=",
      status: "active",
      not_before: "2026-12-27",
      not_after: null
    }
    /* ,{
      kid: "2027a",
      alg: "Ed25519",
      public: "PASTE YOUR PUBLIC KEY HERE",
      status: "active",
      not_before: "2027-01-01",
      not_after: null
    } */
  ]
};
