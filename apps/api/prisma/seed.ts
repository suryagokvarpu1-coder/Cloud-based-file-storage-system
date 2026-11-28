import { PrismaClient, RoleName, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

export async function seedDatabase(client: PrismaClient = prisma) {
  const permissionsData = [
    { code: 'files:read', description: 'Read own and shared files' },
    { code: 'files:write', description: 'Upload and modify files' },
    { code: 'files:delete', description: 'Delete own files' },
    { code: 'shares:manage', description: 'Create and revoke shared links' },
    { code: 'admin:users', description: 'View and manage users' },
    { code: 'admin:quotas', description: 'Manage user storage quotas' },
    { code: 'admin:audit', description: 'View system audit logs' },
    { code: 'admin:moderation', description: 'Review and remove reported files' },
    { code: 'admin:roles', description: 'Assign and modify user roles' },
  ];

  for (const perm of permissionsData) {
    await client.permission.upsert({
      where: { code: perm.code },
      update: { description: perm.description },
      create: perm,
    });
  }

  const allPerms = await client.permission.findMany();
  const permMap = new Map(allPerms.map((p) => [p.code, p.id]));

  const roleConfigs: Array<{
    name: RoleName;
    description: string;
    perms: string[];
  }> = [
    {
      name: RoleName.SUPER_ADMIN,
      description: 'Full platform governance, role assignment, and security oversight',
      perms: permissionsData.map((p) => p.code),
    },
    {
      name: RoleName.ADMIN,
      description: 'User management, quota administration, and audit monitoring',
      perms: [
        'files:read',
        'files:write',
        'files:delete',
        'shares:manage',
        'admin:users',
        'admin:quotas',
        'admin:audit',
        'admin:moderation',
      ],
    },
    {
      name: RoleName.STANDARD_USER,
      description: 'Standard cloud storage user',
      perms: ['files:read', 'files:write', 'files:delete', 'shares:manage'],
    },
  ];

  const roles: Record<string, string> = {};
  for (const cfg of roleConfigs) {
    const role = await client.role.upsert({
      where: { name: cfg.name },
      update: { description: cfg.description },
      create: { name: cfg.name, description: cfg.description },
    });
    roles[cfg.name] = role.id;

    for (const code of cfg.perms) {
      const permissionId = permMap.get(code);
      if (permissionId) {
        await client.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId } },
          update: {},
          create: { roleId: role.id, permissionId },
        });
      }
    }
  }

  const seedUsers = [
    {
      email: 'superadmin@cedarvault.io',
      name: 'Elena Vance',
      password: 'CedarSuper!2026',
      roleId: roles[RoleName.SUPER_ADMIN],
      quotaBytes: BigInt(50 * 1024 * 1024 * 1024), // 50 GB
    },
    {
      email: 'admin@cedarvault.io',
      name: 'Marcus Thorne',
      password: 'CedarAdmin!2026',
      roleId: roles[RoleName.ADMIN],
      quotaBytes: BigInt(20 * 1024 * 1024 * 1024), // 20 GB
    },
    {
      email: 'demo@cedarvault.io',
      name: 'Aria Chen',
      password: 'CedarUser!2026',
      roleId: roles[RoleName.STANDARD_USER],
      quotaBytes: BigInt(5 * 1024 * 1024 * 1024), // 5 GB
    },
  ];

  for (const u of seedUsers) {
    const existing = await client.user.findUnique({ where: { email: u.email } });
    if (!existing) {
      const passwordHash = await bcrypt.hash(u.password, 12);
      const created = await client.user.create({
        data: {
          email: u.email,
          name: u.name,
          passwordHash,
          emailVerified: true,
          status: UserStatus.ACTIVE,
          roleId: u.roleId,
          quota: {
            create: {
              limitBytes: u.quotaBytes,
              usedBytes: BigInt(0),
              warningThresholdPct: 85,
            },
          },
        },
      });

      await client.folder.create({
        data: {
          name: 'Documents',
          ownerId: created.id,
          path: '/Documents',
        },
      });
    }
  }
}

if (require.main === module) {
  seedDatabase()
    .then(async () => {
      console.log('CedarVault database seeded successfully.');
      await prisma.$disconnect();
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
