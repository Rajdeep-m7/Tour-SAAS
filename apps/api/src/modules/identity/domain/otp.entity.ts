/** One pending login code per mobile number. Only a hash of the code is ever stored. */
export interface OtpRecord {
  id: string;
  phone: string;
  codeHash: string;
  attempts: number;
  createdAt: Date;
  expiresAt: Date;
}
