// Paytm's official checksum package ships without types. Only the two calls AU Food uses are declared.
declare module "paytmchecksum" {
  const PaytmChecksum: {
    generateSignature(params: string | Record<string, string>, key: string): Promise<string>;
    verifySignature(params: string | Record<string, string>, key: string, checksum: string): boolean;
  };
  export default PaytmChecksum;
}
