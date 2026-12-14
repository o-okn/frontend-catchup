import type { Client, InferResponseType } from 'api/client';

// httpResource<T> に渡す応答の型。API の型付きクライアントの型から取り出す（呼ぶのは HttpClient）
export type ProjectList = InferResponseType<Client['api']['projects']['$get'], 200>;
export type ProjectDetail = InferResponseType<Client['api']['projects'][':projectId']['$get'], 200>;
export type TaskPage = InferResponseType<
  Client['api']['projects'][':projectId']['tasks']['$get'],
  200
>;
export type Task = InferResponseType<Client['api']['tasks'][':taskId']['$get'], 200>;
export type CommentList = InferResponseType<
  Client['api']['tasks'][':taskId']['comments']['$get'],
  200
>;
