import mongoose, { type Connection } from 'mongoose';

const { EJSON } = mongoose.mongo.BSON;

/**
 * The records of each collection, one line of text per record. The text is MongoDB Extended JSON,
 * which keeps exact amounts, dates and IDs.
 */
export type RecordLines = Record<string, string[]>;

/** Reads all collections at the same moment, so that no visit is without its clinic. */
export async function readRecords(connection: Connection, names: string[]): Promise<RecordLines> {
  const records: RecordLines = {};
  await connection.transaction(
    async (session) => {
      for (const name of names) {
        const documents = await connection.collection(name).find({}, { session }).toArray();
        records[name] = documents.map((document) => EJSON.stringify(document, { relaxed: false }));
      }
    },
    { readConcern: { level: 'snapshot' } },
  );
  return records;
}

/** Replaces the content of all collections. If anything fails, the old records stay. */
export async function replaceRecords(
  connection: Connection,
  names: string[],
  records: RecordLines,
): Promise<void> {
  await connection.transaction(async (session) => {
    for (const name of names) {
      const collection = connection.collection(name);
      await collection.deleteMany({}, { session });
      // Not through the models: they would set new timestamps.
      const documents = (records[name] ?? []).map(
        (line) => EJSON.parse(line) as Record<string, unknown>,
      );
      if (documents.length > 0) await collection.insertMany(documents, { session });
    }
  });
}
