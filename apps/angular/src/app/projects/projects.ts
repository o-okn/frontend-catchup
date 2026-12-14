import { httpResource } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import type { Client, InferResponseType } from 'api/client';
import { API_URL } from '../api-url';

type ProjectList = InferResponseType<Client['api']['projects']['$get'], 200>;

@Component({
  selector: 'app-projects',
  templateUrl: './projects.html',
})
export class Projects {
  private readonly apiUrl = inject(API_URL);

  protected readonly projects = httpResource<ProjectList>(() => `${this.apiUrl}/api/projects`);
}
