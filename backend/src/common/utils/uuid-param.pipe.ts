import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { UUID_PATTERN } from './validation';

/** Rechaza con 400 los :id mal formados antes de que lleguen a la base de datos. */
@Injectable()
export class UuidParamPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (typeof value !== 'string' || !UUID_PATTERN.test(value)) throw new BadRequestException('Identificador invalido.');
    return value.toLowerCase();
  }
}
