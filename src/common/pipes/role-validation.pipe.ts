
import {
  PipeTransform,
  Injectable,
  ArgumentMetadata,
  BadRequestException,
} from '@nestjs/common';
import { ALLOWED_ROLES } from '../../modules/admin/dto/admin.dto.js';

@Injectable()
export class RoleValidationPipe implements PipeTransform<string> {
  transform(value: string, metadata: ArgumentMetadata): string {
    if (typeof value !== 'string' || !ALLOWED_ROLES.includes(value as any)) {
      throw new BadRequestException(
        `Invalid role '${value}' for ${metadata.data}. Allowed: ${ALLOWED_ROLES.join(', ')}`,
      );
    }
    return value;
  }
}
