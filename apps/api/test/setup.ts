import mongoose from 'mongoose';
import { afterAll, beforeAll } from 'vitest';

const TEST_DB = 'toursaas_test';

beforeAll(async () => {
  const uri = process.env.MONGO_URI;
  if (!uri?.endsWith(`/${TEST_DB}`)) {
    throw new Error(`Refusing to run: MONGO_URI must end with /${TEST_DB} (tests wipe this database)`);
  }
  await mongoose.connect(uri);
  // Build every index first, so unique-index behaviour is what production has.
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
});

afterAll(async () => {
  if (mongoose.connection.name === TEST_DB) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
