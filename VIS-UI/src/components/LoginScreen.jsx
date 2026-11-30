import React, { useContext, useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { toast } from "./ui/toast";
import { invokeApi, HTTP_METHODS } from "../utils/http-service";
import { HOSTNAME, REST_URLS } from "../utils/endpoints";
import { setOfflineData } from "../utils/offline-services";
import { UserContext } from "../context";
import { Box } from "@mui/material";
import { Eye, EyeOff } from "lucide-react"; // 👈 import icons

export function LoginScreen({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isPasswordVisible, setIsPasswordVisible] = useState(false); // 👈 toggle state
  const [isLoading, setIsLoading] = useState(false);
  const { user, setUser } = useContext(UserContext);

  const handleLogin = () => {
    setIsLoading(true);
    invokeApi(HTTP_METHODS.POST, `${HOSTNAME}${REST_URLS.LOGIN}`, {
      email,
      password,
    })
      .then((res) => {
        if (res.message) {
          toast.error(res.message);
        } else {
          const { user, tokens = {} } = res;
          const userData = { ...user, role: user.roleId.name };
          if (userData) setOfflineData("user", userData);
          if (tokens) setOfflineData("tokens", tokens);
          setUser(userData);
          onLogin(userData);
        }
      })
      .catch(() => {
        toast.error("Login failed. Please try again.");
      });
    setIsLoading(false);
  };

  const handleQuickLogin = (user) => {
    toast.success(`Logged in as ${user.name}`);
    onLogin(user);
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter") {
      handleLogin();
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center">
          <h2 className="mt-6 text-3xl font-bold text-gray-900">
            Enterprise Security Portal
          </h2>
          <p className="mt-2 text-sm text-gray-600">
            Sign in to access the surveillance system
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Sign In</CardTitle>
            <CardDescription>
              Enter your credentials to access the system
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Box className="space-y-6" onKeyDown={handleKeyDown}>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={isPasswordVisible ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                    className="pr-10"
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-3 flex items-center text-gray-500 hover:text-gray-700"
                    onClick={() => setIsPasswordVisible((prev) => !prev)}
                  >
                    {isPasswordVisible ? (
                      <EyeOff size={20} />
                    ) : (
                      <Eye size={20} />
                    )}
                  </button>
                </div>
              </div>

              <Button className="w-full" onClick={handleLogin}>
                {isLoading ? "Signing in..." : "Sign In"}
              </Button>
            </Box>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
