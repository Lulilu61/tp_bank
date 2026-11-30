import { Pipe, type PipeTransform } from '@angular/core';

const formatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

@Pipe({ name: 'snails' })
export class SnailsPipe implements PipeTransform {
  transform(cents: number): string {
    return `${formatter.format(cents / 100)} Snails`;
  }
}