import { action } from "@solidjs/router";
import { saveComment, saveNewTask, saveStatus, saveTask } from "./server/tasks";

// 書き込みの action。中身はサーバー関数（"use server"）なので、ブラウザには「/_server?id=… へ POST する」参照だけが届く。
// <form action={createTask} method="post"> は JS なしでもその URL への普通の POST になる。
// ID は .with() で渡さず hidden の入力で送る（.with の引数は URL に付き、JS なしで戻ったときの
// useSubmission の照合から外れるため）。サーバーで確かめ直す
export const createTask = action(async (formData: FormData) => {
  "use server";
  return await saveNewTask(formData);
}, "createTask");

export const updateTask = action(async (formData: FormData) => {
  "use server";
  return await saveTask(formData);
}, "updateTask");

export const changeStatus = action(async (formData: FormData) => {
  "use server";
  return await saveStatus(formData);
}, "changeStatus");

export const postComment = action(async (formData: FormData) => {
  "use server";
  return await saveComment(formData);
}, "postComment");
