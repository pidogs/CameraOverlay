{
  description = "Camera Viewfinder HUD (Vite)";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  };

  outputs = { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
      ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      apps = forAllSystems (pkgs: {
        default = {
          type = "app";
          meta.description = "Run the Camera HUD dev server";
          program = pkgs.lib.getExe (pkgs.writeShellApplication {
            name = "camera-hud";
            runtimeInputs = [ pkgs.nodejs_26 ];
            text = ''
              if [ ! -f package.json ]; then
                echo "Error: run 'nix run' from the project root containing package.json." >&2
                exit 1
              fi

              if [ ! -d node_modules ]; then
                npm install
              fi

              exec npm run dev -- "$@"
            '';
          });
        };
      });

      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShell {
          packages = [ pkgs.nodejs_26 ];
        };
      });
    };
}
