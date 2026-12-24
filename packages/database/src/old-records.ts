import mongoose, { type Connection, type mongo } from 'mongoose';

/** Records that belong to a family, by collection. The second group is also about one member. */
const SHARED = ['clinics', 'agent_drafts', 'agent_audit_logs'];
const OF_MEMBERS = ['dental_visits', 'expenses', 'attachments'];

/** A profile that exists before its owner has signed in. Signing in gives it the real name. */
export const PLACEHOLDER_NAME = 'Me';

/**
 * Whether there are records from before families existed. They had an `ownerId`, and did not say
 * whom they were about. The models no longer know them, so this looks at the collections directly.
 */
export async function hasOldRecords(connection: Connection): Promise<boolean> {
  for (const name of [...SHARED, ...OF_MEMBERS]) {
    if (await connection.collection(name).findOne({ ownerId: { $exists: true } })) return true;
  }
  for (const name of OF_MEMBERS) {
    if (await connection.collection(name).findOne({ familyMemberId: { $exists: false } })) {
      return true;
    }
  }
  return false;
}

/**
 * Turns old records into current ones: `ownerId` becomes `familyId` with the same value, and every
 * record is assigned to the owner's own profile. Nothing else changes. Can be repeated safely.
 * Returns the number of visits, expenses and files that were assigned.
 */
export async function convertOldRecords(
  connection: Connection,
  session: mongo.ClientSession,
): Promise<number> {
  // They do not name a member, so they could not be confirmed. The agent prepares them again.
  await connection
    .collection('agent_drafts')
    .deleteMany({ ownerId: { $exists: true }, status: 'pending' }, { session });

  for (const name of [...SHARED, ...OF_MEMBERS]) {
    await connection
      .collection(name)
      .updateMany(
        { ownerId: { $exists: true } },
        { $rename: { ownerId: 'familyId' } },
        { session },
      );
  }

  let assigned = 0;
  for (const name of OF_MEMBERS) {
    const collection = connection.collection(name);
    const withoutMember = { familyMemberId: { $exists: false } };
    const families = await collection.distinct('familyId', withoutMember, { session });
    for (const familyId of families as mongo.ObjectId[]) {
      const familyMemberId = await ownProfile(connection, session, familyId);
      const { modifiedCount } = await collection.updateMany(
        { ...withoutMember, familyId },
        { $set: { familyMemberId } },
        { session },
      );
      assigned += modifiedCount;
    }
  }
  return assigned;
}

async function ownProfile(
  connection: Connection,
  session: mongo.ClientSession,
  familyId: mongo.ObjectId,
): Promise<mongo.ObjectId> {
  const members = connection.collection('family_members');
  const existing = await members.findOne({ familyId, relationship: 'self' }, { session });
  if (existing) return existing._id;

  const now = new Date();
  const { insertedId } = await members.insertOne(
    {
      _id: new mongoose.Types.ObjectId(),
      familyId,
      firstName: PLACEHOLDER_NAME,
      lastName: null,
      relationship: 'self',
      dateOfBirth: null,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    },
    { session },
  );
  return insertedId;
}
