import { httpResource } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { errorMessage } from '../api-error';
import type { ProjectList } from '../api-types';
import { API_URL } from '../api-url';

@Component({
  selector: 'app-projects',
  imports: [RouterLink],
  templateUrl: './projects.html',
})
export class Projects {
  private readonly apiUrl = inject(API_URL);

  protected readonly projects = httpResource<ProjectList>(() => `${this.apiUrl}/api/projects`);
  protected readonly errorMessage = errorMessage;
}
