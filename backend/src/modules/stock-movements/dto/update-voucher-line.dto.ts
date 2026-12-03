import { IsEnum, IsIn, IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { MovementType } from '../entities/movement-type.enum';

export class UpdateVoucherLineDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) productId?: number;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(1) quantity?: number;
  @IsOptional() @IsEnum(MovementType) movementType?: MovementType;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) unitCost?: number;
  @IsOptional() @IsIn(['PEN', 'USD']) currency?: 'PEN' | 'USD';
  @IsOptional() @IsString() reason?: string;
  @IsOptional() @IsString() voucherDate?: string;
  @IsOptional() @IsString() voucherPersonnel?: string;
  @IsOptional() @IsString() voucherShift?: string;
  @IsOptional() @IsString() deliveredBy?: string;
  @IsOptional() @IsString() receivedBy?: string;
  @IsOptional() @IsString() areaManager?: string;
  @IsOptional() @IsString() voucherComments?: string;
  @IsOptional() @IsString() deliveredSignature?: string;
  @IsOptional() @IsString() receivedSignature?: string;
}
