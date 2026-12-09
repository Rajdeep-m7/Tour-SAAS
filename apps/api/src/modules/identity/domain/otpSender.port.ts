/** Delivers a login code to a phone. The WhatsApp (WAAgent / Meta) sender implements this. */
export interface OtpSenderPort {
  sendCode(phoneE164: string, code: string): Promise<void>;
}
