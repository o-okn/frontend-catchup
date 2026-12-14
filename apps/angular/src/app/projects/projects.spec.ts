import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { render, screen } from '@testing-library/angular';
import { Projects } from './projects';

describe('Projects', () => {
  it('API から取ったプロジェクトを並べる', async () => {
    await render(Projects, {
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);

    expect(screen.getByText('読み込み中…')).toBeTruthy();

    http.expectOne('http://localhost:8787/api/projects').flush({
      items: [
        {
          id: 1,
          name: 'Web サイトのリニューアル',
          description: '説明 1',
          createdAt: '',
          updatedAt: '',
        },
        { id: 2, name: '社内ツール', description: '説明 2', createdAt: '', updatedAt: '' },
      ],
    });

    expect(await screen.findAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('Web サイトのリニューアル')).toBeTruthy();
    http.verify();
  });

  it('API がエラーを返したら知らせる', async () => {
    await render(Projects, {
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);

    http
      .expectOne('http://localhost:8787/api/projects')
      .flush(
        { error: { code: 'simulated_failure', message: '失敗' } },
        { status: 503, statusText: 'Service Unavailable' },
      );

    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
