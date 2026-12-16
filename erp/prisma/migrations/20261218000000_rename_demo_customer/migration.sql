-- Data fix requested by the owner: rename demo customer CUS-DEMO-002.
-- Only touches the row while it still carries the original seed name, so a later manual edit is never overwritten.
INSERT INTO "AuditLog" ("id", "userId", "action", "entity", "entityId", "data", "createdAt")
SELECT gen_random_uuid()::text, NULL, 'customer.update', 'Customer', "id",
       jsonb_build_object('name', 'نورة صالح السبيعي', 'previousName', "name", 'via', 'migration 20261218000000_rename_demo_customer'),
       CURRENT_TIMESTAMP
FROM "Customer" WHERE "code" = 'CUS-DEMO-002' AND "name" = 'Sara Al-Mutairi';

UPDATE "Customer" SET "name" = 'نورة صالح السبيعي', "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'CUS-DEMO-002' AND "name" = 'Sara Al-Mutairi';
