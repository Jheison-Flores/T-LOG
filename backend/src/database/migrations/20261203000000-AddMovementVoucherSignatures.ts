import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMovementVoucherSignatures20261203000000 implements MigrationInterface {
  name = 'AddMovementVoucherSignatures20261203000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "stock_movements" ADD COLUMN IF NOT EXISTS "delivered_signature" text');
    await queryRunner.query('ALTER TABLE "stock_movements" ADD COLUMN IF NOT EXISTS "received_signature" text');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "stock_movements" DROP COLUMN IF EXISTS "received_signature"');
    await queryRunner.query('ALTER TABLE "stock_movements" DROP COLUMN IF EXISTS "delivered_signature"');
  }
}
