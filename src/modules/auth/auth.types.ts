export interface AuthCredentialsInput {
  email: string;
  password: string;
}

export interface AuthResponse {
  user: {
    id: string;
    email: string;
    createdAt?: Date;
  };
  accessToken: string;
}
